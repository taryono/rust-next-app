"use client";

import { fileUrl } from "@/lib/api";
import { categoryIcon, formatBytes } from "@/lib/services";

interface Props {
  filePath: string;
  fileName: string;
  category?: string;
  fileSize?: number;
  title?: string;
}

/** Preview file yang baru berhasil diunggah, sesuai kategorinya. */
export default function FilePreview({ filePath, fileName, category, fileSize, title }: Props) {
  const url = fileUrl(filePath);
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const cat = category ?? "";

  return (
    <div className="card card-arsip border-success mb-4">
      <div className="card-header bg-success text-white d-flex align-items-center gap-2 py-2">
        <i className="bi bi-check-circle-fill"></i>
        <span className="fw-semibold">Upload berhasil</span>
        <span className="ms-auto small text-truncate">{fileName}</span>
      </div>
      <div className="card-body">
        {cat === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={title ?? fileName} className="img-fluid rounded border" />
        ) : cat === "video" ? (
          <video src={url} controls className="w-100 rounded border" />
        ) : cat === "audio" ? (
          <audio src={url} controls className="w-100" />
        ) : ext === "pdf" ? (
          <iframe src={url} title={title ?? fileName} className="w-100 border rounded" style={{ height: 420 }} />
        ) : (
          <div className="text-center py-4">
            <i className={`bi ${categoryIcon(cat)} display-1 text-primary`}></i>
            <div className="fw-semibold mt-2">{title ?? fileName}</div>
            <div className="text-muted small">{fileName}</div>
          </div>
        )}
        <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
          {fileSize !== undefined && (
            <span className="badge bg-secondary">{formatBytes(fileSize)}</span>
          )}
          {cat && <span className="badge text-dark" style={{ background: "#fce2e3" }}>{cat}</span>}
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary ms-auto">
            <i className="bi bi-box-arrow-up-right me-1"></i>Buka
          </a>
          <a href={url} download={fileName} className="btn btn-sm btn-primary">
            <i className="bi bi-download me-1"></i>Download
          </a>
        </div>
      </div>
    </div>
  );
}
