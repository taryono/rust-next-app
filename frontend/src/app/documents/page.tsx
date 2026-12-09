"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import { fileUrl } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  CATEGORIES,
  categoryIcon,
  createDocument,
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
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("title", title);
      form.append("description", description);
      await createDocument(form);
      setTitle("");
      setDescription("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await load(search, category);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setBusy(false);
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
    <main className="container py-4">
      <h1 className="h3 mb-3">
        <i className="bi bi-file-earmark-text me-2"></i>Dokumen Saya
      </h1>

      {error && (
        <div className="alert alert-danger alert-dismissible" role="alert">
          {error}
          <button type="button" className="btn-close" onClick={() => setError(null)}></button>
        </div>
      )}

      <div className="card mb-4">
        <div className="card-header fw-semibold">Unggah Dokumen</div>
        <div className="card-body">
          <form onSubmit={onUpload} className="row g-3">
            <div className="col-md-4">
              <label className="form-label">Judul</label>
              <input
                className="form-control"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Kosongkan untuk pakai nama file"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label">Deskripsi</label>
              <input
                className="form-control"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Deskripsi singkat (opsional)"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label">File</label>
              <input
                ref={fileRef}
                type="file"
                className="form-control"
                accept={DOCUMENT_ACCEPT}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                required
              />
              <div className="form-text">
                PDF, Office, OpenDocument, gambar, arsip, data, audio &amp; video. Maks 100 MB.
              </div>
            </div>
            <div className="col-md-1 d-flex align-items-end">
              <button className="btn btn-primary w-100" disabled={busy}>
                {busy ? (
                  <span className="spinner-border spinner-border-sm"></span>
                ) : (
                  <i className="bi bi-upload"></i>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="input-group mb-3">
        <span className="input-group-text">
          <i className="bi bi-search"></i>
        </span>
        <input
          className="form-control"
          placeholder="Cari dokumen…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            load(e.target.value, category);
          }}
        />
      </div>

      <div className="btn-group mb-3 flex-wrap" role="group" aria-label="Filter kategori">
        {CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            className={`btn btn-sm ${category === c.value ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => {
              setCategory(c.value);
              load(search, c.value);
            }}
          >
            <i className={`bi ${c.icon} me-1`}></i>
            {c.label}
          </button>
        ))}
      </div>

      {editing && (
        <form onSubmit={onSaveEdit} className="card card-body mb-3">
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
              <button className="btn btn-success flex-fill">Simpan</button>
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

      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Judul</th>
                <th>File</th>
                {showOwner && <th>Pemilik</th>}
                <th>Ukuran</th>
                <th>Diunggah</th>
                <th className="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {docs.length === 0 && (
                <tr>
                  <td colSpan={showOwner ? 6 : 5} className="text-center text-muted py-4">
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
                  <td>{d.file_name}</td>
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
    </main>
  );
}

export default function DocumentsPage() {
  return (
    <AuthGuard>
      <DocumentsContent />
    </AuthGuard>
  );
}
