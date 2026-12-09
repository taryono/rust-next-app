"use client";

import { MsIcon } from "@/components/ArsipKuShell";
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
    <div className="bg-light-surface-container-lowest border border-light-tertiary rounded overflow-hidden">
      <div className="bg-light-tertiary text-light-on-tertiary px-4 py-2.5 flex items-center gap-2">
        <MsIcon name="check_circle" size={20} />
        <span className="font-label text-label-lg">Upload berhasil</span>
        <span className="ml-auto font-mono text-mono-sm truncate">{fileName}</span>
      </div>
      <div className="p-4">
        {cat === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={title ?? fileName} className="max-w-full rounded border border-light-outline-variant" />
        ) : cat === "video" ? (
          <video src={url} controls className="w-full rounded border border-light-outline-variant" />
        ) : cat === "audio" ? (
          <audio src={url} controls className="w-full" />
        ) : ext === "pdf" ? (
          <iframe src={url} title={title ?? fileName} className="w-full border border-light-outline-variant rounded" style={{ height: 420 }} />
        ) : (
          <div className="text-center py-6 flex flex-col items-center gap-2">
            <MsIcon name={categoryIcon(cat)} size={56} className="text-light-primary" />
            <div className="font-label text-label-lg text-light-on-surface">{title ?? fileName}</div>
            <div className="font-body text-body-sm text-light-on-surface-variant">{fileName}</div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 mt-4">
          {fileSize !== undefined && (
            <span className="px-2.5 py-1 rounded-full bg-light-surface-container font-mono text-mono-sm text-light-on-surface">
              {formatBytes(fileSize)}
            </span>
          )}
          {cat && (
            <span className="px-2.5 py-1 rounded-full bg-light-surface-container font-label text-label-sm text-light-on-surface">
              {cat}
            </span>
          )}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-primary text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change font-label text-label-sm"
          >
            <MsIcon name="open_in_new" size={16} />
            Buka
          </a>
          <a
            href={url}
            download={fileName}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-sm"
          >
            <MsIcon name="download" size={16} />
            Download
          </a>
        </div>
      </div>
    </div>
  );
}
