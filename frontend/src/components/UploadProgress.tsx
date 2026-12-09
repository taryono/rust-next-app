"use client";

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
      <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert">
        <i className="bi bi-exclamation-triangle-fill"></i>
        <div className="flex-grow-1">
          <strong>Upload gagal:</strong> {error}
        </div>
      </div>
    );
  }
  if (!progress) return null;

  const done = progress.percent >= 100;
  return (
    <div className="card border-primary mb-3">
      <div className="card-body py-3">
        <div className="d-flex align-items-center gap-2 mb-2">
          <i className={`bi ${done ? "bi-check-circle-fill text-success" : "bi-cloud-arrow-up text-primary"}`}></i>
          <span className="fw-semibold text-truncate flex-grow-1">{fileName}</span>
          <span className="badge bg-primary">{progress.percent}%</span>
          {!done && onCancel && (
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={onCancel}>
              Batal
            </button>
          )}
        </div>
        <div
          className="progress"
          role="progressbar"
          aria-valuenow={progress.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          style={{ height: "1.25rem" }}
        >
          <div
            className={`progress-bar progress-bar-striped ${done ? "bg-success" : "progress-bar-animated"}`}
            style={{ width: `${progress.percent}%` }}
          >
            {progress.percent}%
          </div>
        </div>
        <div className="text-muted small mt-1">
          {formatBytes(progress.uploadedBytes)} dari {formatBytes(progress.totalBytes)} ·
          chunk {progress.currentChunk}/{progress.totalChunks}
          {done ? " · memproses di server…" : " · mengunggah…"}
        </div>
      </div>
    </div>
  );
}
