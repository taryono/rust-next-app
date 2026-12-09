"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import {
  apiError,
  getExtensions,
  saveExtensions,
  type ExtensionsData,
} from "@/lib/services";

function ExtensionEditor({
  title,
  hint,
  list,
  onChange,
  inputId,
}: {
  title: string;
  hint: string;
  list: string[];
  onChange: (next: string[]) => void;
  inputId: string;
}) {
  const [input, setInput] = useState("");

  function add() {
    const ext = input.trim().replace(/^\./, "").toLowerCase();
    if (ext && !list.includes(ext)) {
      onChange([...list, ext]);
    }
    setInput("");
  }

  return (
    <div className="mb-4">
      <h3 className="h6 fw-semibold mb-1">{title}</h3>
      <p className="text-muted small">{hint}</p>
      <div className="d-flex flex-wrap gap-2 mb-3">
        {list.map((ext) => (
          <span
            key={ext}
            className="badge bg-light text-dark border font-monospace d-inline-flex align-items-center gap-1"
            style={{ fontSize: "0.85rem" }}
          >
            .{ext}
            <button
              type="button"
              className="btn btn-sm btn-link text-danger p-0 lh-1"
              aria-label={`Hapus ekstensi ${ext}`}
              onClick={() => onChange(list.filter((e) => e !== ext))}
            >
              <i className="bi bi-x"></i>
            </button>
          </span>
        ))}
        {list.length === 0 && (
          <span className="text-danger small">Daftar kosong — minimal satu ekstensi.</span>
        )}
      </div>
      <div className="input-group" style={{ maxWidth: 320 }}>
        <span className="input-group-text">.</span>
        <input
          id={inputId}
          className="form-control"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="mis. epub"
        />
        <button type="button" className="btn btn-outline-primary" onClick={add}>
          <i className="bi bi-plus-lg me-1"></i>
          Tambah
        </button>
      </div>
    </div>
  );
}

function ExtensionsContent() {
  const [data, setData] = useState<ExtensionsData>({ document: [], image: [] });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getExtensions()
      .then(setData)
      .catch((e) => setError(apiError(e)));
  }, []);

  async function onSave() {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const saved = await saveExtensions(data);
      setData(saved);
      setSuccess("Daftar ekstensi berhasil disimpan dan langsung berlaku untuk upload berikutnya.");
    } catch (e) {
      setError(apiError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell active="pengaturan">
      <Link href="/admin/settings" className="text-decoration-none small fw-semibold">
        <i className="bi bi-arrow-left me-1"></i>
        Kembali ke Pengaturan
      </Link>
      <section className="mt-2 mb-4">
        <h1 className="h3 mb-1">Ekstensi yang Diizinkan</h1>
        <p className="text-muted mb-0">
          Tambah atau hapus ekstensi file yang boleh diunggah. Divalidasi server
          pada setiap upload — perubahan langsung berlaku.
        </p>
      </section>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="alert alert-success" role="alert">
          {success}
        </div>
      )}

      <div className="card card-arsip card-body" style={{ maxWidth: 760 }}>
        <ExtensionEditor
          title="Dokumen"
          hint="Untuk menu Dokumen — dokumen kantor, gambar scan, arsip, data, dan media."
          list={data.document}
          onChange={(document) => setData((d) => ({ ...d, document }))}
          inputId="ext-doc-input"
        />
        <ExtensionEditor
          title="Foto / Galeri"
          hint="Untuk foto di Album & Galeri — khusus berkas gambar."
          list={data.image}
          onChange={(image) => setData((d) => ({ ...d, image }))}
          inputId="ext-img-input"
        />
        <div className="d-flex justify-content-end gap-2">
          <Link href="/admin/settings" className="btn btn-outline-secondary">
            Batal
          </Link>
          <button
            className="btn btn-primary d-inline-flex align-items-center gap-2"
            onClick={onSave}
            disabled={saving || data.document.length === 0 || data.image.length === 0}
          >
            {saving ? (
              <span className="spinner-border spinner-border-sm"></span>
            ) : (
              <i className="bi bi-save"></i>
            )}
            Simpan Ekstensi
          </button>
        </div>
      </div>
    </AppShell>
  );
}

export default function ExtensionsSettingsPage() {
  return (
    <AuthGuard>
      <ExtensionsContent />
    </AuthGuard>
  );
}
