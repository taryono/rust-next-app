"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import {
  ErrorAlert,
  PageHeader,
  cardCls,
  iconBtnCls,
  inputCls,
  labelCls,
  primaryBtnCls,
  tdCls,
  thCls,
} from "@/components/arsipku-ui";
import FilePreview from "@/components/FilePreview";
import UploadProgressBar from "@/components/UploadProgress";
import { fileUrl } from "@/lib/api";
import { chunkedUpload, type UploadProgress } from "@/lib/upload";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  CATEGORIES,
  categoryIcon,
  deleteDocument,
  DOCUMENT_ACCEPT,
  formatBytes,
  listDocuments,
  updateDocument,
  type DocumentItem,
} from "@/lib/services";

function DocumentsContent() {
  const currentUser = useAuthStore((s) => s.user);
  const showOwner = currentUser?.role === "admin" || currentUser?.role === "superadmin";
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DocumentItem | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastUploaded, setLastUploaded] = useState<DocumentItem | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (q = "", cat = "") => {
    try {
      setDocs(await listDocuments(q, cat));
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Pilih file dulu");
      return;
    }
    setBusy(true);
    setError(null);
    setUploadError(null);
    setLastUploaded(null);
    setProgress({
      percent: 0,
      uploadedBytes: 0,
      totalBytes: file.size,
      currentChunk: 0,
      totalChunks: Math.max(1, Math.ceil(file.size / (2 * 1024 * 1024))),
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const doc = await chunkedUpload<DocumentItem>({
        kind: "document",
        file,
        title,
        description,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setLastUploaded(doc);
      setTitle("");
      setDescription("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await load(search, category);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : apiError(err));
    } finally {
      setBusy(false);
      setProgress(null);
      abortRef.current = null;
    }
  }

  async function onDelete(doc: DocumentItem) {
    if (!confirm(`Hapus dokumen "${doc.title}"?`)) return;
    try {
      await deleteDocument(doc.id);
      await load(search, category);
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      await updateDocument(editing.id, editing.title, editing.description ?? "");
      setEditing(null);
      await load(search, category);
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <ArsipKuShell active="dokumen">
      <PageHeader
        title="Dokumen Saya"
        subtitle="Unggah, cari, unduh, dan kelola semua dokumen kamu."
        icon="description"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <section className={cardCls}>
        <header className="px-5 py-3 border-b border-light-outline-variant font-headline text-title-md text-light-on-surface">
          Unggah Dokumen
        </header>
        <form onSubmit={onUpload} className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-4">
            <label className={labelCls}>Judul</label>
            <input
              className={inputCls}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Kosongkan untuk pakai nama file"
            />
          </div>
          <div className="md:col-span-4">
            <label className={labelCls}>Deskripsi</label>
            <input
              className={inputCls}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat (opsional)"
            />
          </div>
          <div className="md:col-span-3">
            <label className={labelCls}>File</label>
            <input
              ref={fileRef}
              type="file"
              className={inputCls}
              accept={DOCUMENT_ACCEPT}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              required
            />
          </div>
          <div className="md:col-span-1 md:pt-[26px]">
            <button type="submit" className={`${primaryBtnCls} w-full`} disabled={busy} title="Unggah">
              <MsIcon name={busy ? "hourglass_top" : "upload"} size={20} />
            </button>
          </div>
          <p className="md:col-span-12 font-body text-body-sm text-light-on-surface-variant">
            PDF, Office, OpenDocument, gambar, arsip, data, audio &amp; video. Maks 100 MB.
          </p>
        </form>
      </section>

      {(busy || uploadError) && (
        <UploadProgressBar
          fileName={file?.name ?? lastUploaded?.file_name ?? ""}
          progress={progress}
          error={uploadError}
          onCancel={() => abortRef.current?.abort()}
        />
      )}

      {lastUploaded && !busy && (
        <FilePreview
          filePath={lastUploaded.file_path}
          fileName={lastUploaded.file_name}
          category={lastUploaded.category}
          fileSize={lastUploaded.file_size}
          title={lastUploaded.title}
        />
      )}

      <div className="flex flex-col gap-3">
        <div className="relative max-w-xl">
          <MsIcon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-light-outline" />
          <input
            className={`${inputCls} pl-10`}
            placeholder="Cari dokumen…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              load(e.target.value, category);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter kategori">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                category === c.value
                  ? "bg-light-primary text-light-on-primary"
                  : "border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
              }`}
              onClick={() => {
                setCategory(c.value);
                load(search, c.value);
              }}
            >
              <MsIcon name={c.icon} size={16} />
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {editing && (
        <form onSubmit={onSaveEdit} className={`${cardCls} p-5 flex flex-col gap-3`}>
          <div className="font-headline text-title-md text-light-on-surface">Edit Dokumen</div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <input
                className={inputCls}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                required
              />
            </div>
            <div className="md:col-span-5">
              <input
                className={inputCls}
                value={editing.description ?? ""}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Deskripsi"
              />
            </div>
            <div className="md:col-span-2 flex gap-2">
              <button type="submit" className={`${primaryBtnCls} flex-1`}>Simpan</button>
              <button
                type="button"
                className="flex-1 inline-flex items-center justify-center px-3 py-2 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low font-label text-label-lg"
                onClick={() => setEditing(null)}
              >
                Batal
              </button>
            </div>
          </div>
        </form>
      )}

      <section className={`${cardCls} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={thCls}>Judul</th>
                <th className={thCls}>File</th>
                {showOwner && <th className={thCls}>Pemilik</th>}
                <th className={thCls}>Ukuran</th>
                <th className={thCls}>Diunggah</th>
                <th className={`${thCls} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {docs.length === 0 && (
                <tr>
                  <td colSpan={showOwner ? 6 : 5} className="px-4 py-10 text-center font-body text-body-md text-light-on-surface-variant">
                    Belum ada dokumen. Unggah dokumen pertamamu di atas.
                  </td>
                </tr>
              )}
              {docs.map((d) => (
                <tr key={d.id} className="border-b border-light-outline-variant/60 hover:bg-light-surface-container-low transition-colors duration-state-change">
                  <td className={tdCls}>
                    <div className="font-label text-label-lg flex items-center gap-2">
                      <MsIcon name={categoryIcon(d.category)} size={20} className="text-light-primary shrink-0" />
                      {d.title}
                    </div>
                    {d.description && (
                      <div className="font-body text-body-sm text-light-on-surface-variant mt-0.5">{d.description}</div>
                    )}
                  </td>
                  <td className={`${tdCls} font-mono text-mono-sm`}>{d.file_name}</td>
                  {showOwner && <td className={tdCls}>{d.owner_name ?? "-"}</td>}
                  <td className={tdCls}>{formatBytes(d.file_size)}</td>
                  <td className={tdCls}>{new Date(d.created_at).toLocaleDateString("id-ID")}</td>
                  <td className={`${tdCls} text-right`}>
                    <div className="inline-flex gap-1.5">
                      <a className={iconBtnCls} href={fileUrl(d.file_path)} target="_blank" rel="noreferrer" title="Unduh / buka">
                        <MsIcon name="download" size={17} />
                      </a>
                      <button type="button" className={iconBtnCls} onClick={() => setEditing(d)} title="Edit">
                        <MsIcon name="edit" size={17} />
                      </button>
                      <button
                        type="button"
                        className={`${iconBtnCls} hover:!bg-light-error-container hover:!text-light-error hover:!border-light-error`}
                        onClick={() => onDelete(d)}
                        title="Hapus"
                      >
                        <MsIcon name="delete" size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ArsipKuShell>
  );
}

export default function DocumentsPage() {
  return (
    <AuthGuard>
      <DocumentsContent />
    </AuthGuard>
  );
}
