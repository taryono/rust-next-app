"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import {
  apiError,
  formatBytes,
  getStorageSettings,
  savePolicy,
  saveQuotas,
  type StorageSettingsData,
} from "@/lib/services";

function gb(bytes: number): string {
  return (bytes / 1_000_000_000).toLocaleString("id-ID", {
    maximumFractionDigits: 1,
  });
}

function QuotaContent() {
  const [data, setData] = useState<StorageSettingsData | null>(null);
  const [quotaInputs, setQuotaInputs] = useState<Record<string, string>>({});
  const [maxFile, setMaxFile] = useState("");
  const [warnPct, setWarnPct] = useState("");
  const [trashDays, setTrashDays] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [savingQuota, setSavingQuota] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

  async function load() {
    try {
      const s = await getStorageSettings();
      setData(s);
      setQuotaInputs(
        Object.fromEntries(
          s.divisions.map((d) => [d.folder_id, d.quota_gb != null ? String(d.quota_gb) : ""]),
        ),
      );
      setMaxFile(String(s.max_file_mb));
      setWarnPct(String(s.capacity_warn_percent));
      setTrashDays(String(s.trash_retention_days));
    } catch (e) {
      setError(apiError(e));
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Total alokasi dari input saat ini (untuk indikator 80%).
  const allocatedNow = data
    ? data.divisions.reduce((sum, d) => {
        const v = quotaInputs[d.folder_id]?.trim();
        return sum + (v ? Number(v) || 0 : 0);
      }, 0) * 1_000_000_000
    : 0;
  const overLimit = data != null && allocatedNow > data.max_alloc_bytes;
  const allocPct =
    data && data.max_alloc_bytes > 0
      ? Math.min(100, Math.round((allocatedNow / data.max_alloc_bytes) * 100))
      : 0;
  const diskUsedPct =
    data && data.disk_total_bytes > 0
      ? Math.round((data.disk_used_bytes / data.disk_total_bytes) * 100)
      : 0;
  const warnActive = data != null && diskUsedPct >= data.capacity_warn_percent;

  async function onSaveQuota() {
    if (!data) return;
    setError(null);
    setSuccess(null);
    setSavingQuota(true);
    try {
      await saveQuotas(
        data.divisions.map((d) => {
          const v = quotaInputs[d.folder_id]?.trim();
          return { folder_id: d.folder_id, quota_gb: v ? Number(v) : null };
        }),
      );
      setSuccess("Kuota divisi berhasil disimpan.");
      await load();
    } catch (e) {
      setError(apiError(e));
    } finally {
      setSavingQuota(false);
    }
  }

  async function onSavePolicy() {
    setError(null);
    setSuccess(null);
    setSavingPolicy(true);
    try {
      await savePolicy({
        max_file_mb: Number(maxFile),
        capacity_warn_percent: Number(warnPct),
        trash_retention_days: Number(trashDays),
      });
      setSuccess("Kebijakan sistem berhasil disimpan dan langsung berlaku.");
      await load();
    } catch (e) {
      setError(apiError(e));
    } finally {
      setSavingPolicy(false);
    }
  }

  return (
    <AppShell active="pengaturan">
      <Link href="/admin/settings" className="text-decoration-none small fw-semibold">
        <i className="bi bi-arrow-left me-1"></i>
        Kembali ke Pengaturan
      </Link>
      <section className="mt-2 mb-4">
        <h1 className="h3 mb-1">Atur Kuota Penyimpanan</h1>
        <p className="text-muted mb-0">
          Kelola alokasi hardisk per divisi, batas ukuran unggahan, dan ambang
          peringatan otomatis.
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
      {warnActive && (
        <div className="alert alert-warning" role="alert">
          <i className="bi bi-exclamation-triangle me-2"></i>
          Kapasitas disk sudah terpakai {diskUsedPct}% — melewati ambang peringatan{" "}
          {data?.capacity_warn_percent}%.
        </div>
      )}

      <div className="row g-4 align-items-start">
        {/* ===== Alokasi Kuota Divisi ===== */}
        <div className="col-lg-7">
          <article className="card card-arsip h-100">
            <div className="card-body">
              <h2 className="h5 mb-0">Alokasi Kuota Divisi</h2>
              <p className="text-muted small">
                Total kapasitas server tersedia:{" "}
                <strong>{data ? `${gb(data.disk_total_bytes)} GB` : "…"}</strong> (
                {data ? `${gb(data.disk_used_bytes)} GB` : "…"} terpakai) •
                Kapasitas hardisk server: {data ? `${gb(data.disk_total_bytes)} GB` : "…"},
                bebas {data ? `${gb(data.disk_free_bytes)} GB` : "…"}
              </p>

              <div className="mb-3">
                <div className="d-flex justify-content-between small mb-1">
                  <span className="text-muted">
                    Total alokasi divisi: <strong>{gb(allocatedNow)} GB</strong>
                  </span>
                  <span className={overLimit ? "text-danger fw-semibold" : "text-muted"}>
                    maks 80% disk: {data ? `${gb(data.max_alloc_bytes)} GB` : "…"}
                  </span>
                </div>
                <div className="progress" style={{ height: 8 }}>
                  <div
                    className={`progress-bar ${overLimit ? "bg-danger" : ""}`}
                    style={{
                      width: `${allocPct}%`,
                      background: overLimit ? undefined : "#780026",
                    }}
                  ></div>
                </div>
                {overLimit && (
                  <div className="text-danger small mt-1">
                    Total alokasi melebihi 80% kapasitas disk — kurangi kuota salah
                    satu divisi.
                  </div>
                )}
              </div>

              <div className="d-flex flex-column gap-3 mb-3">
                {(data?.divisions ?? []).length === 0 && (
                  <div className="text-muted small border rounded p-3">
                    Belum ada folder divisi. Buat folder induk dulu di halaman Album
                    (khusus superadmin).
                  </div>
                )}
                {(data?.divisions ?? []).map((d) => (
                  <div
                    key={d.folder_id}
                    className="border rounded p-3 d-flex align-items-center gap-3 flex-wrap"
                    style={{ background: "#FFF5F5" }}
                  >
                    <div className="flex-grow-1" style={{ minWidth: 180 }}>
                      <div className="fw-semibold">Divisi {d.name}</div>
                      <div className="text-muted small">
                        {d.path} • Terpakai: {formatBytes(d.used_bytes)} • {d.file_count}{" "}
                        file (termasuk subfolder)
                      </div>
                    </div>
                    <div className="input-group" style={{ width: 170 }}>
                      <input
                        type="number"
                        min={0}
                        className="form-control text-end"
                        aria-label={`Kuota ${d.name} dalam GB`}
                        value={quotaInputs[d.folder_id] ?? ""}
                        onChange={(e) =>
                          setQuotaInputs((prev) => ({
                            ...prev,
                            [d.folder_id]: e.target.value,
                          }))
                        }
                        placeholder="Tanpa batas"
                      />
                      <span className="input-group-text">GB</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-end">
                <button
                  className="btn btn-primary d-inline-flex align-items-center gap-2"
                  onClick={onSaveQuota}
                  disabled={savingQuota || overLimit || !data}
                >
                  {savingQuota ? (
                    <span className="spinner-border spinner-border-sm"></span>
                  ) : (
                    <i className="bi bi-save"></i>
                  )}
                  Simpan Kuota
                </button>
              </div>
            </div>
          </article>
        </div>

        {/* ===== Kebijakan Sistem ===== */}
        <div className="col-lg-5">
          <article className="card card-arsip h-100">
            <div className="card-body">
              <h2 className="h5 mb-0">Kebijakan Sistem</h2>
              <p className="text-muted small">Aturan batas unggahan dan notifikasi kapasitas</p>

              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="policy-max-file">
                  Maksimal Ukuran per File (MB)
                </label>
                <input
                  id="policy-max-file"
                  type="number"
                  min={1}
                  className="form-control"
                  value={maxFile}
                  onChange={(e) => setMaxFile(e.target.value)}
                />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="policy-warn">
                  Peringatan Kapasitas Penuh (%)
                </label>
                <input
                  id="policy-warn"
                  type="number"
                  min={1}
                  max={100}
                  className="form-control"
                  value={warnPct}
                  onChange={(e) => setWarnPct(e.target.value)}
                />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="policy-trash">
                  Masa Simpan Sampah (Hari)
                </label>
                <input
                  id="policy-trash"
                  type="number"
                  min={1}
                  className="form-control"
                  value={trashDays}
                  onChange={(e) => setTrashDays(e.target.value)}
                />
                <div className="form-text">
                  File di Sampah yang melewati masa ini dihapus permanen otomatis saat
                  halaman Sampah dibuka.
                </div>
              </div>

              <div className="text-end">
                <button
                  className="btn btn-primary d-inline-flex align-items-center gap-2"
                  onClick={onSavePolicy}
                  disabled={savingPolicy || !data}
                >
                  {savingPolicy ? (
                    <span className="spinner-border spinner-border-sm"></span>
                  ) : (
                    <i className="bi bi-save"></i>
                  )}
                  Simpan Kebijakan
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </AppShell>
  );
}

export default function QuotaSettingsPage() {
  return (
    <AuthGuard>
      <QuotaContent />
    </AuthGuard>
  );
}
