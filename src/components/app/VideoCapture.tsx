"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, RotateCcw, Square, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { api, errorMessage, uploadWithProgress } from "@/lib/api-client";
import { formatBytes, formatSeconds } from "@/lib/format";
import { useAsset } from "@/lib/hooks";
import type { AssetDto, UploadTicket } from "@/lib/types";
import { ErrorBanner, Spinner } from "./ui";

const MAX_SEC = 90;
const MAX_BYTES = 200 * 1024 * 1024;

type Phase =
  | { kind: "idle" }
  | { kind: "recording"; startedAt: number }
  | { kind: "recorded"; blob: Blob; url: string }
  | { kind: "uploading"; progress: number }
  | { kind: "processing"; assetId: string }
  | { kind: "ready"; asset: AssetDto };

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export function VideoCapture({ onAsset, initial }: { onAsset: (assetId: string | null) => void; initial?: AssetDto | null }) {
  const [phase, setPhase] = useState<Phase>(initial?.status === "ready" ? { kind: "ready", asset: initial } : { kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [camOn, setCamOn] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const previewRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const processingId = phase.kind === "processing" ? phase.assetId : null;
  // Poll the asset while the worker transcodes it; SWR calls back on each successful fetch.
  useAsset(processingId, Boolean(processingId), (polled) => {
    if (polled.status === "ready") {
      setPhase({ kind: "ready", asset: polled });
      onAsset(polled.id);
    } else if (polled.status === "failed") {
      setError(polled.error ? `Processing failed: ${polled.error}` : "Processing failed. Try another file.");
      setPhase({ kind: "idle" });
      onAsset(null);
    }
  });

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  }, []);

  useEffect(() => () => stopStream(), [stopStream]);

  // Recording timer + auto-stop at MAX_SEC
  useEffect(() => {
    if (phase.kind !== "recording") return;
    const id = setInterval(() => {
      const s = (Date.now() - phase.startedAt) / 1000;
      setElapsed(s);
      if (s >= MAX_SEC) recorderRef.current?.stop();
    }, 200);
    return () => clearInterval(id);
  }, [phase]);

  async function openCamera() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 } }, audio: true });
      streamRef.current = stream;
      setCamOn(true);
      requestAnimationFrame(() => {
        if (previewRef.current) {
          previewRef.current.srcObject = stream;
          previewRef.current.muted = true;
          previewRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      setError("Couldn't access your camera or microphone. Check browser permissions, or upload a file instead.");
    }
  }

  function startRecording() {
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickMimeType();
    const rec = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 2_500_000 } : undefined);
    chunksRef.current = [];
    rec.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
    rec.onstop = () => {
      const type = (rec.mimeType || mimeType || "video/webm").split(";")[0];
      const blob = new Blob(chunksRef.current, { type });
      stopStream();
      setPhase({ kind: "recorded", blob, url: URL.createObjectURL(blob) });
    };
    recorderRef.current = rec;
    rec.start(250);
    setElapsed(0);
    setPhase({ kind: "recording", startedAt: Date.now() });
  }

  async function upload(blob: Blob, fileName: string) {
    setError(null);
    if (blob.size > MAX_BYTES) {
      setError(`That file is ${formatBytes(blob.size)}; the limit is ${formatBytes(MAX_BYTES)}.`);
      return;
    }
    try {
      setPhase({ kind: "uploading", progress: 0 });
      const ticket = await api.post<UploadTicket>("/api/v1/uploads", { fileName, mimeType: blob.type || "video/mp4", sizeBytes: blob.size });
      await uploadWithProgress(ticket.uploadUrl, blob, ticket.headers, (p) => setPhase({ kind: "uploading", progress: p }));
      await api.post(`/api/v1/uploads/${ticket.assetId}/complete`);
      setPhase({ kind: "processing", assetId: ticket.assetId });
    } catch (e) {
      setError(errorMessage(e));
      setPhase({ kind: "idle" });
    }
  }

  function reset() {
    if (phase.kind === "recorded") URL.revokeObjectURL(phase.url);
    stopStream();
    setPhase({ kind: "idle" });
    onAsset(null);
  }

  const frame = "relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-black";

  return (
    <div className="space-y-3">
      <ErrorBanner message={error} />

      {phase.kind === "idle" && !camOn ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={openCamera} className="glass flex flex-col items-center gap-2 rounded-2xl p-6 text-center transition hover:bg-white/[0.07]">
            <span className="grid size-12 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 text-white"><Camera className="size-5" /></span>
            <span className="font-medium">Record now</span>
            <span className="text-xs text-muted">Up to {MAX_SEC} seconds, straight from your camera</span>
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="glass flex flex-col items-center gap-2 rounded-2xl p-6 text-center transition hover:bg-white/[0.07]">
            <span className="grid size-12 place-items-center rounded-xl bg-white/10"><Upload className="size-5" /></span>
            <span className="font-medium">Upload a video</span>
            <span className="text-xs text-muted">MP4, MOV or WebM · up to {formatBytes(MAX_BYTES)}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-m4v,video/3gpp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f, f.name);
              e.target.value = "";
            }}
          />
        </div>
      ) : null}

      {(phase.kind === "idle" && camOn) || phase.kind === "recording" ? (
        <div className={frame}>
          <video ref={previewRef} playsInline muted className="size-full -scale-x-100 object-cover" />
          {phase.kind === "recording" ? (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
              <span className="size-2 animate-pulse rounded-full bg-red-500" /> {formatSeconds(elapsed)} / {formatSeconds(MAX_SEC)}
            </div>
          ) : null}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 bg-gradient-to-t from-black/70 to-transparent p-4">
            {phase.kind === "recording" ? (
              <Button type="button" onClick={() => recorderRef.current?.stop()} className="!bg-white !bg-none !text-black"><Square className="size-4" fill="currentColor" /> Stop</Button>
            ) : (
              <>
                <Button type="button" variant="secondary" onClick={stopStream}>Cancel</Button>
                <Button type="button" onClick={startRecording}><span className="size-3 rounded-full bg-red-500" /> Start recording</Button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {phase.kind === "recorded" ? (
        <div className="space-y-3">
          <div className={frame}><video src={phase.url} controls playsInline className="size-full" /></div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={reset}><RotateCcw className="size-4" /> Retake</Button>
            <Button type="button" onClick={() => upload(phase.blob, `recording.${phase.blob.type.includes("mp4") ? "mp4" : "webm"}`)}><Upload className="size-4" /> Use this video</Button>
          </div>
        </div>
      ) : null}

      {phase.kind === "uploading" ? (
        <div className="glass rounded-2xl p-5">
          <div className="mb-2 flex items-center justify-between text-sm"><span>Uploading…</span><span className="text-muted">{Math.round(phase.progress * 100)}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-accent-500 transition-all" style={{ width: `${phase.progress * 100}%` }} /></div>
        </div>
      ) : null}

      {phase.kind === "processing" ? (
        <div className="glass flex items-center gap-3 rounded-2xl p-5 text-sm"><Spinner className="size-5" /> Optimising your video for WhatsApp… this usually takes under a minute. You can keep writing your message.</div>
      ) : null}

      {phase.kind === "ready" ? (
        <div className="space-y-3">
          <div className={frame}><video src={phase.asset.playbackUrl ?? undefined} poster={phase.asset.thumbnailUrl ?? undefined} controls playsInline className="size-full" /></div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5 text-emerald-200"><CheckCircle2 className="size-4" /> Video ready{phase.asset.durationSec ? ` · ${formatSeconds(phase.asset.durationSec)}` : ""}</span>
            <Button type="button" variant="ghost" onClick={reset}><RotateCcw className="size-4" /> Replace</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
