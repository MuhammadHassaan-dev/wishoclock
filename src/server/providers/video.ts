import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { env } from "@/server/lib/env";
import { logger } from "@/server/lib/logger";
import { LIMITS } from "@/server/domain/constants";

function ffmpegBin(): string {
  const fromEnv = env().FFMPEG_PATH;
  if (fromEnv) return fromEnv;
  // ffmpeg-static ships a platform binary; resolved lazily so the web app never loads it.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const bin = require("ffmpeg-static") as string | null;
  if (!bin) throw new Error("ffmpeg binary not found: set FFMPEG_PATH");
  return bin;
}

function run(args: string[]): Promise<{ stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin(), args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (d) => {
      stderr += d.toString();
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve({ stderr });
      else reject(new Error(`ffmpeg exited with ${code}: ${stderr.slice(-2000)}`));
    });
  });
}

export type ProbeResult = { durationSec: number | null; width: number | null; height: number | null };

/** Parses duration/dimensions from ffmpeg's banner output (no ffprobe needed). */
export async function probe(inputPath: string): Promise<ProbeResult> {
  let stderr = "";
  try {
    // "-f null -" would decode everything; instead run with no output and read the banner.
    await run(["-hide_banner", "-i", inputPath]);
  } catch (e) {
    stderr = (e as Error).message; // ffmpeg exits 1 when no output is given; the banner is in stderr
  }
  const dur = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
  const dim = /Video:.*?\s(\d{2,5})x(\d{2,5})[\s,]/.exec(stderr);
  return {
    durationSec: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null,
    width: dim ? Number(dim[1]) : null,
    height: dim ? Number(dim[2]) : null,
  };
}

export type TranscodeResult = { sizeBytes: number; attemptedProfiles: string[] };

/**
 * Produces a WhatsApp/email-friendly MP4: H.264 main profile, AAC, faststart,
 * capped at 90s, ≤720p. If the result exceeds WhatsApp's 16 MB limit it
 * re-encodes at progressively lower quality.
 */
export async function transcodeToMp4(inputPath: string, outputPath: string): Promise<TranscodeResult> {
  const profiles = [
    { label: "720p-crf26", scale: 720, crf: 26, audio: "96k" },
    { label: "540p-crf28", scale: 540, crf: 28, audio: "64k" },
    { label: "480p-crf31", scale: 480, crf: 31, audio: "64k" },
  ];
  const attempted: string[] = [];
  for (const p of profiles) {
    attempted.push(p.label);
    await run([
      "-y",
      "-hide_banner",
      "-loglevel", "error",
      "-i", inputPath,
      "-t", String(LIMITS.maxVideoDurationSec),
      "-vf", `scale='min(${p.scale},iw)':-2:flags=lanczos,format=yuv420p`,
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-profile:v", "main",
      "-level", "3.1",
      "-crf", String(p.crf),
      "-r", "30",
      "-c:a", "aac",
      "-b:a", p.audio,
      "-ac", "2",
      "-movflags", "+faststart",
      outputPath,
    ]);
    const { size } = await stat(outputPath);
    if (size <= LIMITS.whatsappMaxVideoBytes) return { sizeBytes: size, attemptedProfiles: attempted };
    logger.warn({ size, profile: p.label }, "transcode output above WhatsApp limit; retrying smaller");
  }
  const { size } = await stat(outputPath);
  return { sizeBytes: size, attemptedProfiles: attempted };
}

/** JPEG poster frame at ~1s (or first frame for very short clips). */
export async function extractThumbnail(inputPath: string, outputPath: string, atSec = 1) {
  await run([
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-ss", String(atSec),
    "-i", inputPath,
    "-frames:v", "1",
    "-vf", "scale='min(960,iw)':-2",
    "-q:v", "3",
    outputPath,
  ]);
}
