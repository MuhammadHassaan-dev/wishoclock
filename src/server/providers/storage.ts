import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/server/lib/env";

let client: S3Client | undefined;

function s3(): S3Client {
  if (!client) {
    const e = env();
    client = new S3Client({
      region: e.STORAGE_REGION,
      endpoint: e.STORAGE_ENDPOINT || undefined,
      forcePathStyle: e.STORAGE_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: e.STORAGE_ACCESS_KEY_ID,
        secretAccessKey: e.STORAGE_SECRET_ACCESS_KEY,
      },
    });
  }
  return client;
}

const bucket = () => env().STORAGE_BUCKET;

/** Key layout: uploads are private; processed media lives under `public/` (CDN-friendly). */
export const storageKeys = {
  original: (userId: string, assetId: string, ext: string) =>
    `uploads/${userId}/${assetId}/original.${ext}`,
  processed: (assetId: string) => `public/videos/${assetId}.mp4`,
  thumbnail: (assetId: string) => `public/thumbs/${assetId}.jpg`,
};

/** Presigned PUT the browser uses to upload directly to storage (never through our server). */
export async function presignUpload(key: string, contentType: string, expiresInSec = 15 * 60) {
  const cmd = new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType });
  return getSignedUrl(s3(), cmd, { expiresIn: expiresInSec });
}

/** Presigned GET (max 7 days per SigV4). */
export async function presignDownload(key: string, expiresInSec = 7 * 24 * 3600) {
  const cmd = new GetObjectCommand({ Bucket: bucket(), Key: key });
  return getSignedUrl(s3(), cmd, { expiresIn: Math.min(expiresInSec, 604800) });
}

/**
 * URL third parties (WhatsApp, email clients, browsers) can fetch.
 * Uses the public CDN base when configured, otherwise a long-lived presigned URL.
 */
export async function publicUrl(key: string): Promise<string> {
  const base = env().STORAGE_PUBLIC_BASE_URL;
  if (base) return `${base.replace(/\/$/, "")}/${key}`;
  return presignDownload(key);
}

export async function objectExists(key: string): Promise<{ size: number; contentType?: string } | null> {
  try {
    const head = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: head.ContentLength ?? 0, contentType: head.ContentType };
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name === "NotFound" || name === "NoSuchKey") return null;
    throw e;
  }
}

export async function downloadToFile(key: string, destPath: string) {
  const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!res.Body) throw new Error(`Empty body for ${key}`);
  await pipeline(res.Body as Readable, createWriteStream(destPath));
}

export async function uploadFile(key: string, filePath: string, contentType: string, size?: number) {
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: createReadStream(filePath),
      ContentType: contentType,
      ContentLength: size,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

export async function deleteObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
