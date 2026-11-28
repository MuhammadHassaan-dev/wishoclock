import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { assets, type Asset } from "@/server/db/schema";
import { LIMITS } from "@/server/domain/constants";
import { badRequest, conflict, notFound, unprocessable } from "@/server/lib/errors";
import { newId } from "@/server/lib/ids";
import { logger } from "@/server/lib/logger";
import {
  deleteObject,
  downloadToFile,
  objectExists,
  presignUpload,
  publicUrl,
  storageKeys,
  uploadFile,
} from "@/server/providers/storage";
import { extractThumbnail, probe, transcodeToMp4 } from "@/server/providers/video";
import { enqueueProcessVideo } from "@/server/queue";

/* ------------------------------------------------------------------ */
/* Schemas                                                             */
/* ------------------------------------------------------------------ */

export const uploadInput = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(LIMITS.allowedVideoMime),
  sizeBytes: z.number().int().positive().max(LIMITS.maxUploadBytes),
});
export type UploadInput = z.infer<typeof uploadInput>;

const extFor = (mime: string, fileName: string) => {
  const fromName = path.extname(fileName).replace(".", "").toLowerCase();
  if (fromName && /^[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  return { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-m4v": "m4v", "video/3gpp": "3gp" }[mime] ?? "bin";
};

/* ------------------------------------------------------------------ */
/* API-facing operations                                               */
/* ------------------------------------------------------------------ */

export async function createUpload(userId: string, input: UploadInput) {
  const id = newId();
  const key = storageKeys.original(userId, id, extFor(input.mimeType, input.fileName));
  const [asset] = await db
    .insert(assets)
    .values({ id, userId, kind: "video", status: "pending_upload", originalKey: key, mimeType: input.mimeType, sizeBytes: input.sizeBytes })
    .returning();
  const expiresInSec = 15 * 60;
  const uploadUrl = await presignUpload(key, input.mimeType, expiresInSec);
  return {
    assetId: asset.id,
    uploadUrl,
    method: "PUT" as const,
    headers: { "Content-Type": input.mimeType },
    expiresAt: new Date(Date.now() + expiresInSec * 1000).toISOString(),
  };
}

export async function completeUpload(userId: string, assetId: string) {
  const asset = await getOwnedAsset(userId, assetId);
  if (asset.status !== "pending_upload") {
    if (asset.status === "failed") throw conflict("This upload failed; start a new upload");
    return withUrls(asset); // idempotent
  }
  const head = await objectExists(asset.originalKey);
  if (!head) throw badRequest("Upload not found in storage yet. Finish the PUT first.");
  if (head.size > LIMITS.maxUploadBytes) {
    await deleteObject(asset.originalKey).catch(() => undefined);
    await db.update(assets).set({ status: "failed", error: "file too large" }).where(eq(assets.id, assetId));
    throw unprocessable(`Video exceeds the ${LIMITS.maxUploadBytes / 1024 / 1024} MB limit`);
  }
  const [updated] = await db
    .update(assets)
    .set({ status: "uploaded", sizeBytes: head.size })
    .where(eq(assets.id, assetId))
    .returning();
  await enqueueProcessVideo(assetId);
  return withUrls(updated);
}

export async function getOwnedAsset(userId: string, id: string): Promise<Asset> {
  const [row] = await db.select().from(assets).where(and(eq(assets.id, id), eq(assets.userId, userId))).limit(1);
  if (!row) throw notFound("Upload");
  return row;
}

export async function withUrls(asset: Asset) {
  const ready = asset.status === "ready";
  return {
    ...asset,
    playbackUrl: ready && asset.processedKey ? await publicUrl(asset.processedKey) : null,
    thumbnailUrl: ready && asset.thumbnailKey ? await publicUrl(asset.thumbnailKey) : null,
  };
}

/* ------------------------------------------------------------------ */
/* Worker-side processing                                              */
/* ------------------------------------------------------------------ */

export async function processVideo(assetId: string) {
  const log = logger.child({ assetId, job: "process-video" });
  const [asset] = await db.select().from(assets).where(eq(assets.id, assetId)).limit(1);
  if (!asset) throw new Error("asset not found");
  if (asset.status === "ready") return log.info("already processed");

  await db.update(assets).set({ status: "processing", error: null }).where(eq(assets.id, assetId));
  const dir = await mkdtemp(path.join(tmpdir(), "greet-"));
  const input = path.join(dir, "input");
  const output = path.join(dir, "output.mp4");
  const thumb = path.join(dir, "thumb.jpg");

  try {
    await downloadToFile(asset.originalKey, input);
    const meta = await probe(input);
    log.info({ meta }, "probed");

    const { sizeBytes, attemptedProfiles } = await transcodeToMp4(input, output);
    const thumbAt = meta.durationSec && meta.durationSec < 1.5 ? 0 : 1;
    await extractThumbnail(output, thumb, thumbAt);

    const processedKey = storageKeys.processed(assetId);
    const thumbnailKey = storageKeys.thumbnail(assetId);
    const thumbSize = (await stat(thumb)).size;
    await Promise.all([
      uploadFile(processedKey, output, "video/mp4", sizeBytes),
      uploadFile(thumbnailKey, thumb, "image/jpeg", thumbSize),
    ]);

    const outMeta = await probe(output);
    await db
      .update(assets)
      .set({
        status: "ready",
        processedKey,
        thumbnailKey,
        processedSizeBytes: sizeBytes,
        durationSec: outMeta.durationSec ?? meta.durationSec,
        width: outMeta.width ?? meta.width,
        height: outMeta.height ?? meta.height,
      })
      .where(eq(assets.id, assetId));
    log.info({ sizeBytes, attemptedProfiles }, "processed");
  } catch (err) {
    await db
      .update(assets)
      .set({ status: "failed", error: (err as Error).message.slice(0, 1000) })
      .where(eq(assets.id, assetId));
    throw err;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Nightly: drop abandoned uploads and failed assets. */
export async function cleanupAssets(now = new Date()) {
  const dayAgo = new Date(now.getTime() - 24 * 3600_000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600_000);
  const stale = await db
    .select()
    .from(assets)
    .where(
      inArray(assets.id, [
        ...(await db.select({ id: assets.id }).from(assets).where(and(eq(assets.status, "pending_upload"), lt(assets.createdAt, dayAgo)))).map((r) => r.id),
        ...(await db.select({ id: assets.id }).from(assets).where(and(eq(assets.status, "failed"), lt(assets.updatedAt, weekAgo)))).map((r) => r.id),
      ]),
    );
  for (const a of stale) {
    await Promise.allSettled(
      [a.originalKey, a.processedKey, a.thumbnailKey].filter(Boolean).map((k) => deleteObject(k as string)),
    );
    await db.delete(assets).where(eq(assets.id, a.id));
  }
  return stale.length;
}
