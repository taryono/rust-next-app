"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import { ErrorAlert, PageHeader } from "@/components/arsipku-ui";
import { fileUrl } from "@/lib/api";
import { chunkedUpload, refreshUploadLimit, validateFile } from "@/lib/upload";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  CATEGORIES,
  categoryIcon,
  deleteDocument,
  DOCUMENT_ACCEPT,
  formatBytes,
  listDocuments,
  listFolders,
  updateDocument,
  type DocumentItem,
  type FolderItem,
} from "@/lib/services";

type QueueStatus = "ready" | "uploading" | "done" | "error";

interface QueueItem {
  id: string;
  file: File;
  status: QueueStatus;
  percent: number;
  error?: string;
  doc?: DocumentItem;
}

function fileIcon(fileName: string): { icon: string; cls: string } {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return { icon: "bi-file-earmark-pdf", cls: "file-ico-pdf" };
  if (["xls", "xlsx", "csv", "ods"].includes(ext))
    return { icon: "bi-file-earmark-spreadsheet", cls: "file-ico-sheet" };
  if (["doc", "docx", "odt", "rtf"].includes(ext))
    return { icon: "bi-file-earmark-word", cls: "file-ico-doc" };
  if (["jpg", "jpeg", "png", "gif", "bmp", "webp", "tif", "tiff"].includes(ext))
    return { icon: "bi-file-image", cls: "file-ico-img" };
  if (["zip", "rar", "7z"].includes(ext)) return { icon: "bi-file-zip", cls: "file-ico-default" };
  if (["mp3", "wav"].includes(ext)) return { icon: "bi-file-music", cls: "file-ico-default" };
  if (["mp4", "mov", "avi"].includes(ext)) return { icon: "bi-file-play", cls: "file-ico-default" };
  return { icon: "bi-file-earmark", cls: "file-ico-default" };
}

function StatusBadge({ item }: { item: QueueItem }) {
  switch (item.status) {
    case "ready":
      return <span className="badge bg-success-subtle text-success">Siap</span>;
    case "uploading":
      return <span className="badge bg-primary">Mengunggah {item.percent}%</span>;
    case "done":
      return <span className="badge bg-success">Selesai</span>;
    case "error":
      return <span className="badge bg-danger">Gagal</span>;
  }
}

function DocumentsContent() {
  const currentUser = useAuthStore((s) => s.user);
  const showOwner = currentUser?.role === "admin" || currentUser?.role === "superadmin";
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DocumentItem | null>(null);

  // Folder/direktori: folder yang boleh diakses user ini + pilihan tujuan/filter
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [targetFolder, setTargetFolder] = useState("");
  const [folderFilter, setFolderFilter] = useState("");

  // Antrean unggah (desain baru: drag & drop + antrean berkas)
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [note, setNote] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (q = "", cat = "", fol = "") => {
    try {
      setDocs(await listDocuments(q, cat, fol));
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
    refreshUploadLimit();
    listFolders()
      .then(setFolders)
      .catch(() => setFolders([]));
  }, [load]);

  function addFiles(files: FileList | File[]) {
    const items: QueueItem[] = Array.from(files).map((file) => {
      const base: QueueItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        status: "ready",
        percent: 0,
      };
      try {
        validateFile(file, "document");
        return base;
      } catch (e) {
        return { ...base, status: "error" as QueueStatus, error: e instanceof Error ? e.message : "File tidak valid" };
      }
    });
    setQueue((prev) => [...prev, ...items]);
  }

  function removeItem(id: string) {
    setQueue((prev) => prev.filter((i) => i.id !== id));
  }

  function patchItem(id: string, patch: Partial<QueueItem>) {
    setQueue((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  async function startUpload() {
    const pending = queue.filter((i) => i.status === "ready");
    if (pending.length === 0) return;
    setUploading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let anyDone = false;
    for (const item of pending) {
      if (controller.signal.aborted) break;
      patchItem(item.id, { status: "uploading", percent: 0 });
      try {
        const doc = await chunkedUpload<DocumentItem>({
          kind: "document",
          file: item.file,
          title: "",
          description: note,
          folderId: targetFolder || undefined,
          signal: controller.signal,
          onProgress: (p) => patchItem(item.id, { percent: p.percent }),
        });
        patchItem(item.id, { status: "done", percent: 100, doc });
        anyDone = true;
      } catch (err) {
        if (controller.signal.aborted) {
          patchItem(item.id, { status: "ready", percent: 0 });
          break;
        }
        patchItem(item.id, {
          status: "error",
          error: err instanceof Error ? err.message : apiError(err),
        });
      }
    }
    setUploading(false);
    abortRef.current = null;
    if (anyDone) await load(search, category, folderFilter);
  }

  function onBatal() {
    if (uploading) {
      abortRef.current?.abort();
    } else {
      setQueue([]);
      setNote("");
    }
  }

  const readyCount = queue.filter((i) => i.status === "ready").length;

  async function onDelete(doc: DocumentItem) {
    if (!confirm(`Hapus dokumen "${doc.title}"?`)) return;
    try {
      await deleteDocument(doc.id);
      await load(search, category, folderFilter);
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
      await load(search, category, folderFilter);
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <AppShell active="dokumen">
      <PageHeader
        title="Dokumen Saya"
        subtitle="Unggah, cari, unduh, dan kelola semua dokumen kamu."
        icon="bi-file-earmark-text"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      {/* ===== Unggah Dokumen (drag & drop + antrean) ===== */}
      <div className="card card-arsip mb-4">
        <div className="card-body p-4">
          <div className="row g-4">
            {/* Kiri: pilih berkas & tujuan */}
            <div className="col-lg-7">
              <h2 className="h5 mb-1">Pilih Berkas &amp; Tujuan</h2>
              <p className="text-muted small">
                Format didukung: pdf, doc, docx, xls, xlsx, csv, ppt, txt, jpg, png, zip,
                mp3, mp4, dan lainnya (maks 100 MB/file)
              </p>

              <div
                className={`dropzone text-center px-3 py-5 mb-3 ${dragging ? "drag" : ""}`}
                role="button"
                tabIndex={0}
                aria-label="Pilih berkas untuk diunggah"
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  addFiles(e.dataTransfer.files);
                }}
              >
                <i className="bi bi-cloud-arrow-up display-5 text-primary d-block mb-2"></i>
                <div className="fw-semibold">Tarik dan lepas berkas di sini</div>
                <div className="text-muted small">
                  atau klik untuk menelusuri berkas dari komputer Anda
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={DOCUMENT_ACCEPT}
                className="d-none"
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />

              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="upload-folder">
                  Folder Tujuan
                </label>
                <select
                  id="upload-folder"
                  className="form-select"
                  value={targetFolder}
                  onChange={(e) => setTargetFolder(e.target.value)}
                >
                  <option value="">/ (tanpa folder)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.path}
                      {f.quota_gb != null ? ` (kuota ${f.quota_gb} GB)` : ""}
                    </option>
                  ))}
                </select>
                <div className="form-text">
                  Hanya folder sesuai izin akses role kamu yang tampil di sini.
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="upload-note">
                  Catatan Unggahan (Opsional)
                </label>
                <input
                  id="upload-note"
                  className="form-control"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Lampiran revisi laporan keuangan kuartal 4"
                />
                <div className="form-text">
                  Catatan dipakai sebagai deskripsi untuk semua berkas dalam antrean ini.
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={onBatal}
                  disabled={queue.length === 0 && !uploading}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="btn btn-primary d-inline-flex align-items-center gap-2"
                  onClick={startUpload}
                  disabled={uploading || readyCount === 0}
                >
                  {uploading ? (
                    <>
                      <span className="spinner-border spinner-border-sm"></span>
                      Mengunggah…
                    </>
                  ) : (
                    <>
                      <i className="bi bi-upload"></i>
                      Mulai Unggah
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Kanan: antrean berkas */}
            <div className="col-lg-5">
              <div className="d-flex align-items-center justify-content-between mb-1">
                <h2 className="h5 mb-0">Antrean Berkas</h2>
                <i className="bi bi-list-ul text-primary"></i>
              </div>
              <p className="text-muted small">
                {queue.length === 0
                  ? "Belum ada berkas dipilih"
                  : `${queue.length} berkas dalam antrean`}
              </p>

              <div className="d-flex flex-column gap-2">
                {queue.length === 0 && (
                  <div className="border rounded p-4 text-center text-muted small">
                    <i className="bi bi-inbox display-6 d-block mb-2"></i>
                    Pilih atau jatuhkan berkas — berkas akan tampil di sini sebelum
                    diunggah.
                  </div>
                )}
                {queue.map((item) => {
                  const fi = fileIcon(item.file.name);
                  const isImage = item.doc && item.doc.category === "image";
                  return (
                    <div key={item.id} className="border rounded p-2 d-flex align-items-center gap-3 bg-white">
                      {isImage && item.doc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={fileUrl(item.doc.file_path)}
                          alt={item.file.name}
                          className="rounded flex-shrink-0"
                          style={{ width: 44, height: 44, objectFit: "cover" }}
                        />
                      ) : (
                        <span className={`file-ico ${fi.cls}`}>
                          <i className={`bi ${fi.icon}`}></i>
                        </span>
                      )}
                      <div className="flex-grow-1 min-w-0" style={{ minWidth: 0 }}>
                        <div className="fw-semibold text-truncate small">{item.file.name}</div>
                        <div className="text-muted small">
                          {formatBytes(item.file.size)}
                          {item.status === "uploading" && (
                            <span className="ms-2" style={{ width: 90, display: "inline-block", verticalAlign: "middle" }}>
                              <span className="progress" style={{ height: 6 }}>
                                <span
                                  className="progress-bar"
                                  style={{ width: `${item.percent}%`, background: "#780026" }}
                                ></span>
                              </span>
                            </span>
                          )}
                          {item.status === "error" && item.error && (
                            <span className="text-danger d-block text-truncate">{item.error}</span>
                          )}
                        </div>
                      </div>
                      <StatusBadge item={item} />
                      {!uploading && item.status !== "uploading" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-link text-muted p-0"
                          aria-label={`Hapus ${item.file.name} dari antrean`}
                          onClick={() => removeItem(item.id)}
                        >
                          <i className="bi bi-x-lg"></i>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===== Cari & filter ===== */}
      <div className="input-group mb-3" style={{ maxWidth: 560 }}>
        <span className="input-group-text">
          <i className="bi bi-search"></i>
        </span>
        <input
          className="form-control"
          placeholder="Cari dokumen…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            load(e.target.value, category, folderFilter);
          }}
        />
      </div>

      <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter kategori">
        {CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            className={`chip-filter ${category === c.value ? "active" : ""}`}
            onClick={() => {
              setCategory(c.value);
              load(search, c.value, folderFilter);
            }}
          >
            <i className={`bi ${c.icon} me-1`}></i>
            {c.label}
          </button>
        ))}
      </div>

      <div className="d-flex align-items-center gap-2 mb-3">
        <label className="form-label fw-semibold mb-0" htmlFor="folder-filter">
          <i className="bi bi-folder2-open me-1"></i>Folder
        </label>
        <select
          id="folder-filter"
          className="form-select"
          style={{ maxWidth: 320 }}
          value={folderFilter}
          onChange={(e) => {
            setFolderFilter(e.target.value);
            load(search, category, e.target.value);
          }}
        >
          <option value="">Semua folder</option>
          <option value="none">Tanpa folder</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.path}
            </option>
          ))}
        </select>
      </div>

      {editing && (
        <form onSubmit={onSaveEdit} className="card card-arsip card-body mb-3">
          <div className="fw-semibold mb-2">Edit Dokumen</div>
          <div className="row g-2">
            <div className="col-md-5">
              <input
                className="form-control"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                required
              />
            </div>
            <div className="col-md-5">
              <input
                className="form-control"
                value={editing.description ?? ""}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Deskripsi"
              />
            </div>
            <div className="col-md-2 d-flex gap-2">
              <button className="btn btn-primary flex-fill">Simpan</button>
              <button
                type="button"
                className="btn btn-outline-secondary flex-fill"
                onClick={() => setEditing(null)}
              >
                Batal
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="card card-arsip">
        <div className="table-responsive">
          <table className="table table-arsip align-middle mb-0">
            <thead>
              <tr>
                <th>Judul</th>
                <th>File</th>
                <th>Folder</th>
                {showOwner && <th>Pemilik</th>}
                <th>Ukuran</th>
                <th>Diunggah</th>
                <th className="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {docs.length === 0 && (
                <tr>
                  <td colSpan={showOwner ? 7 : 6} className="text-center text-muted py-4">
                    Belum ada dokumen. Unggah dokumen pertamamu di atas.
                  </td>
                </tr>
              )}
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>
                    <div className="fw-semibold">
                      <i className={`bi ${categoryIcon(d.category)} me-2 text-primary`}></i>
                      {d.title}
                    </div>
                    {d.description && <div className="text-muted small">{d.description}</div>}
                  </td>
                  <td className="font-monospace small">{d.file_name}</td>
                  <td>
                    {d.folder_name ? (
                      <span className="badge bg-primary-subtle text-primary">
                        <i className="bi bi-folder2 me-1"></i>
                        {d.folder_name}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  {showOwner && <td>{d.owner_name ?? "-"}</td>}
                  <td>{formatBytes(d.file_size)}</td>
                  <td>{new Date(d.created_at).toLocaleDateString("id-ID")}</td>
                  <td className="text-end">
                    <a
                      className="btn btn-sm btn-outline-primary me-1"
                      href={fileUrl(d.file_path)}
                      target="_blank"
                      rel="noreferrer"
                      title="Unduh / buka"
                    >
                      <i className="bi bi-download"></i>
                    </a>
                    <button
                      className="btn btn-sm btn-outline-secondary me-1"
                      onClick={() => setEditing(d)}
                      title="Edit"
                    >
                      <i className="bi bi-pencil"></i>
                    </button>
                    <button
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => onDelete(d)}
                      title="Hapus"
                    >
                      <i className="bi bi-trash"></i>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

export default function DocumentsPage() {
  return (
    <AuthGuard>
      <DocumentsContent />
    </AuthGuard>
  );
}
