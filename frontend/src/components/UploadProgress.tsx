"use client";

import { MsIcon } from "@/components/ArsipKuShell";
import { formatBytes } from "@/lib/services";
import type { UploadProgress as Progress } from "@/lib/upload";

interface Props {
  fileName: string;
  progress: Progress | null;
  error?: string | null;
  onCancel?: () => void;
}

/** Progress bar upload chunked + status error bila gagal. */
export default function UploadProgress({ fileName, progress, error, onCancel }: Props) {
  if (error) {
    return (
      <div className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-4 py-3 font-body text-body-md flex items-center gap-2" role="alert">
        <MsIcon name="error" size={20} className="shrink-0" />
        <div className="flex-1">
          <strong>Upload gagal:</strong> {error}
        </div>
      </div>
    );
  }
  if (!progress) return null;

  const done = progress.percent >= 100;
  return (
    <div className="bg-light-surface-container-lowest border border-light-primary rounded p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <MsIcon
          name={done ? "check_circle" : "cloud_upload"}
          size={20}
          className={done ? "text-light-tertiary shrink-0" : "text-light-primary shrink-0"}
        />
        <span className="font-label text-label-lg text-light-on-surface truncate flex-1">{fileName}</span>
        <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-mono-sm">
          {progress.percent}%
        </span>
        {!done && onCancel && (
          <button
            type="button"
            className="px-3 py-1.5 rounded border border-light-error text-light-error hover:bg-light-error-container transition-colors duration-state-change font-label text-label-sm"
            onClick={onCancel}
          >
            Batal
          </button>
        )}
      </div>
      <div
        className="w-full h-4 rounded-full bg-light-surface-container overflow-hidden"
        role="progressbar"
        aria-valuenow={progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all ${done ? "bg-light-tertiary" : "bg-light-primary"}`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <div className="font-body text-body-sm text-light-on-surface-variant">
        {formatBytes(progress.uploadedBytes)} dari {formatBytes(progress.totalBytes)} ·
        chunk {progress.currentChunk}/{progress.totalChunks}
        {done ? " · memproses di server…" : " · mengunggah…"}
      </div>
    </div>
  );
}
