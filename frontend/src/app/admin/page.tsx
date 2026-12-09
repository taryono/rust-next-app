"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  formatBytes,
  formatBytesBig,
  formatNumber,
  getAdminDashboard,
  timeAgoId,
  type ActivityRow,
  type AdminDashboardData,
  type ChartPoint,
} from "@/lib/services";

type Period = "harian" | "bulanan" | "tahunan";

const PERIOD_META: Record<
  Period,
  { subtitle: string; avgUnit: string }
> = {
  harian: { subtitle: "Jumlah dokumen yang diunggah dalam 7 hari terakhir", avgUnit: "/ hari" },
  bulanan: { subtitle: "Jumlah dokumen yang diunggah per bulan sepanjang tahun ini", avgUnit: "/ bln" },
  tahunan: { subtitle: "Pertumbuhan unggahan dokumen sistem dalam 5 tahun terakhir", avgUnit: "/ thn" },
};

const DONUT_COLORS = ["#780026", "#E11D48", "#004231", "#944651", "#8C7072"];
const UPLOADER_BAR_COLORS = ["#780026", "#9F1239", "#944651", "#004231", "#8C7072"];

function chartSummary(points: ChartPoint[], period: Period) {
  const total = points.reduce((s, p) => s + p.value, 0);
  const avg = points.length ? Math.round(total / points.length) : 0;
  const peak = points.reduce((m, p) => (p.value > m.value ? p : m), { label: "-", value: 0 });
  return {
    total: `${formatNumber(total)} file`,
    avg: `${formatNumber(avg)} ${PERIOD_META[period].avgUnit}`,
    peak: `${formatNumber(peak.value)} (${peak.label})`,
  };
}

function Drawer({
  type,
  data,
  onClose,
}: {
  type: "uploaded" | "deleted";
  data: AdminDashboardData;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const rows = type === "uploaded" ? data.recent_uploads : data.recent_deletes;
  const title =
    type === "uploaded"
      ? `Detail Dokumen Terbaru Diupload (${formatNumber(data.uploads_today)} / ${formatNumber(data.total_files)})`
      : `Detail Dokumen Terakhir Dihapus (${formatNumber(data.deleted_this_week)} / ${formatNumber(data.deleted_total)})`;
  const subtitle =
    type === "uploaded"
      ? "Menampilkan berkas yang baru saja diunggah ke sistem beserta penggunanya."
      : "Menampilkan berkas yang terakhir dihapus dari sistem beserta pelaku penghapusan.";

  const filtered = useMemo(() => {
    const needle = q.toLowerCase().trim();
    if (!needle) return rows;
    return rows.filter(
      (r) =>
        r.file_name.toLowerCase().includes(needle) || r.user_name.toLowerCase().includes(needle)
    );
  }, [q, rows]);

  return (
    <div className="drawer-overlay" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div className="drawer-panel">
        <header className="px-4 py-3 border-bottom d-flex align-items-start justify-content-between gap-3" style={{ background: "#fff0f0" }}>
          <div>
            <h2 id="drawer-title" className="h5 mb-1">{title}</h2>
            <p className="text-muted small mb-0">{subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Tutup panel detail"
            onClick={onClose}
            className="btn btn-outline-secondary btn-sm flex-shrink-0"
          >
            <i className="bi bi-x-lg"></i>
          </button>
        </header>

        <div className="p-4 flex-grow-1 overflow-auto">
          <div className="card card-arsip">
            <div className="card-header bg-white p-2">
              <div className="input-group">
                <span className="input-group-text bg-white border-0">
                  <i className="bi bi-search"></i>
                </span>
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cari nama file atau nama pengguna..."
                  className="form-control border-0 shadow-none"
                />
              </div>
            </div>
            <div className="table-responsive">
              <table className="table table-arsip align-middle mb-0">
                <thead>
                  <tr>
                    <th scope="col">Nama File</th>
                    <th scope="col">Oleh User</th>
                    <th scope="col" className="text-end">Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={3} className="text-center text-muted py-4">
                        Tidak ada file atau pengguna yang cocok dengan pencarian.
                      </td>
                    </tr>
                  )}
                  {filtered.map((r: ActivityRow, i: number) => (
                    <tr key={i}>
                      <td>
                        <div className="fw-medium">{r.file_name}</div>
                        <div className="text-muted small font-monospace">
                          {r.size_bytes !== null ? formatBytes(r.size_bytes) : r.entity_type}
                        </div>
                      </td>
                      <td className="text-muted">{r.user_name}</td>
                      <td className="text-end text-muted font-monospace small">
                        {new Date(r.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <footer className="px-4 py-3 border-top d-flex align-items-center justify-content-between gap-3" style={{ background: "#fff0f0" }}>
          <span className="text-muted small">
            Menampilkan {filtered.length} berkas terbaru
          </span>
          <button type="button" onClick={onClose} className="btn btn-primary">
            Tutup Panel
          </button>
        </footer>
      </div>
    </div>
  );
}

function DashboardContent() {
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("harian");
  const [drawer, setDrawer] = useState<"uploaded" | "deleted" | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await getAdminDashboard());
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (user && user.role === "user") {
    return (
      <AppShell active="admin">
        <div className="alert alert-warning">
          Dashboard admin hanya untuk role admin dan superadmin. Kamu masuk sebagai user biasa —
          gunakan <Link href="/dashboard" className="alert-link">dashboard utama</Link>.
        </div>
      </AppShell>
    );
  }

  const points =
    period === "harian" ? data?.chart_harian ?? [] : period === "bulanan" ? data?.chart_bulanan ?? [] : data?.chart_tahunan ?? [];
  const summary = chartSummary(points, period);
  const maxVal = Math.max(1, ...points.map((p) => p.value));

  const storage = data?.storage;
  const diskTotal = storage?.disk_total_bytes ?? 0;
  const diskFree = storage?.disk_free_bytes ?? 0;
  const diskUsed = Math.max(0, diskTotal - diskFree);
  const usedPct = diskTotal > 0 ? Math.round((diskUsed / diskTotal) * 100) : 0;

  const extTotal = data?.extensions.reduce((s, e) => s + e.count, 0) ?? 0;
  let donutAcc = 0;
  const donutSegments = (data?.extensions ?? []).map((e, i) => {
    const pct = extTotal > 0 ? (e.count / extTotal) * 100 : 0;
    const seg = { ...e, pct, offset: -donutAcc, color: DONUT_COLORS[i % DONUT_COLORS.length] };
    donutAcc += pct;
    return seg;
  });

  const topMax = data?.top_uploaders[0]?.uploads ?? 1;

  const shortcuts: { href: string; icon: string; label: string; superOnly?: boolean }[] = [
    { href: "/documents", icon: "bi-cloud-upload", label: "Unggah File" },
    { href: "/albums", icon: "bi-folder-plus", label: "Buat Folder" },
    { href: "/admin/users", icon: "bi-people", label: "Kelola User", superOnly: true },
    { href: "/audit-logs", icon: "bi-clock-history", label: "Audit Log", superOnly: true },
    { href: "/trash", icon: "bi-arrow-counterclockwise", label: "Pulihkan File" },
    { href: "/admin/settings", icon: "bi-sliders", label: "Atur Kuota" },
  ];

  return (
    <AppShell active="admin">
      {error && (
        <div className="alert alert-danger" role="alert">
          Gagal memuat data dashboard: {error}
        </div>
      )}

      {/* Page Header */}
      <section className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-end gap-3 mb-4">
        <div>
          <h1 className="h3 mb-1">Ringkasan Sistem Dokumen</h1>
          <p className="text-muted mb-0">
            Pantau aktivitas unggahan, penghapusan berkas, kapasitas hardisk, dan statistik pengguna secara langsung.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 text-muted small text-nowrap">
          <i className="bi bi-clock"></i>
          <span className="font-monospace">
            Pembaruan terakhir:{" "}
            {new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })},{" "}
            {new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB
          </span>
        </div>
      </section>

      <div className="row g-4 align-items-start">
        {/* LEFT */}
        <div className="col-lg-8 d-flex flex-column gap-4">
          {/* KPI cards */}
          <section aria-label="Ringkasan dokumen terbaru dan terhapus" className="row g-4">
            <div className="col-md-6">
              <div
                role="button"
                tabIndex={0}
                onClick={() => data && setDrawer("uploaded")}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); data && setDrawer("uploaded"); } }}
                className="card card-arsip card-menu h-100"
                style={{ cursor: "pointer" }}
              >
                <div className="card-body d-flex flex-column gap-3 p-4">
                  <header className="d-flex align-items-start justify-content-between gap-3">
                    <div className="d-flex align-items-center gap-3">
                      <span className="icon-tile icon-tile-sm">
                        <i className="bi bi-cloud-check"></i>
                      </span>
                      <div>
                        <h2 className="h6 fw-semibold mb-0">Dokumen Terbaru Diupload</h2>
                        <p className="text-muted small mb-0">Unggahan hari ini / Total sistem</p>
                      </div>
                    </div>
                    <i className="bi bi-box-arrow-up-right text-primary"></i>
                  </header>
                  <div className="d-flex align-items-baseline gap-2">
                    <span className="display-6 fw-bold">{formatNumber(data?.uploads_today ?? 0)}</span>
                    <span className="h5 text-muted mb-0">/ {formatNumber(data?.total_files ?? 0)}</span>
                  </div>
                  <footer className="pt-3 border-top d-flex align-items-center justify-content-between gap-2 mt-auto">
                    <span className="text-muted small">
                      {data?.last_upload
                        ? `Terakhir oleh ${data.last_upload.user_name} (${timeAgoId(data.last_upload.created_at)})`
                        : "Belum ada unggahan"}
                    </span>
                    <span className="small fw-semibold text-primary text-nowrap">Lihat detail</span>
                  </footer>
                </div>
              </div>
            </div>

            <div className="col-md-6">
              <div
                role="button"
                tabIndex={0}
                onClick={() => data && setDrawer("deleted")}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); data && setDrawer("deleted"); } }}
                className="card card-arsip card-menu h-100"
                style={{ cursor: "pointer" }}
              >
                <div className="card-body d-flex flex-column gap-3 p-4">
                  <header className="d-flex align-items-start justify-content-between gap-3">
                    <div className="d-flex align-items-center gap-3">
                      <span className="icon-tile icon-tile-sm icon-tile-red">
                        <i className="bi bi-trash"></i>
                      </span>
                      <div>
                        <h2 className="h6 fw-semibold mb-0">Dokumen Terakhir Dihapus</h2>
                        <p className="text-muted small mb-0">Dihapus minggu ini / Total dihapus</p>
                      </div>
                    </div>
                    <i className="bi bi-box-arrow-up-right text-danger"></i>
                  </header>
                  <div className="d-flex align-items-baseline gap-2">
                    <span className="display-6 fw-bold">{formatNumber(data?.deleted_this_week ?? 0)}</span>
                    <span className="h5 text-muted mb-0">/ {formatNumber(data?.deleted_total ?? 0)}</span>
                  </div>
                  <footer className="pt-3 border-top d-flex align-items-center justify-content-between gap-2 mt-auto">
                    <span className="text-muted small">
                      {data?.last_delete
                        ? `Terakhir oleh ${data.last_delete.user_name} (${timeAgoId(data.last_delete.created_at)})`
                        : "Belum ada penghapusan"}
                    </span>
                    <span className="small fw-semibold text-danger text-nowrap">Lihat detail</span>
                  </footer>
                </div>
              </div>
            </div>
          </section>

          {/* Shortcuts */}
          <section aria-label="Shortcut menu cepat">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h5 mb-0">Shortcut Menu</h2>
              <span className="text-muted small">Akses cepat modul admin</span>
            </div>
            <div className="row row-cols-2 row-cols-sm-3 row-cols-md-6 g-3">
              {shortcuts
                .filter((s) => !s.superOnly || user?.role === "superadmin")
                .map((s) => (
                  <div className="col" key={s.label}>
                    <Link href={s.href} className="card card-arsip card-menu h-100 text-center">
                      <div className="card-body py-3 px-2 d-flex flex-column align-items-center gap-2">
                        <span className="icon-tile">
                          <i className={`bi ${s.icon}`}></i>
                        </span>
                        <span className="fw-semibold small">{s.label}</span>
                      </div>
                    </Link>
                  </div>
                ))}
            </div>
          </section>

          {/* Chart */}
          <article className="card card-arsip">
            <div className="card-body p-4 d-flex flex-column gap-4">
              <header className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3">
                <div>
                  <h2 className="h5 mb-0">Grafik Aktivitas Upload</h2>
                  <p className="text-muted small mb-0">{PERIOD_META[period].subtitle}</p>
                </div>
                <div className="btn-group" role="tablist" aria-label="Periode grafik upload">
                  {(Object.keys(PERIOD_META) as Period[]).map((p) => (
                    <button
                      key={p}
                      role="tab"
                      aria-selected={period === p}
                      onClick={() => setPeriod(p)}
                      className={`btn btn-sm ${period === p ? "btn-primary" : "btn-outline-secondary"}`}
                    >
                      {p === "harian" ? "Harian" : p === "bulanan" ? "Bulanan" : "Tahunan"}
                    </button>
                  ))}
                </div>
              </header>

              <div className="row g-2 text-center text-sm-start p-3 rounded border" style={{ background: "#fff0f0" }}>
                <div className="col-4">
                  <div className="text-muted small">Total Periode</div>
                  <div className="fw-bold">{summary.total}</div>
                </div>
                <div className="col-4">
                  <div className="text-muted small">Rata-rata</div>
                  <div className="fw-bold">{summary.avg}</div>
                </div>
                <div className="col-4">
                  <div className="text-muted small">Puncak</div>
                  <div className="fw-bold text-primary">{summary.peak}</div>
                </div>
              </div>

              <div role="tabpanel" className="overflow-auto">
                <div className="d-flex align-items-end justify-content-between gap-2 px-2 pt-3 pb-2 border-bottom" style={{ height: 224 }}>
                  {points.map((pt) => {
                    const pct = Math.max(12, Math.round((pt.value / maxVal) * 100));
                    const isPeak = pt.value === maxVal && pt.value > 0;
                    return (
                      <div key={pt.label} className="flex-grow-1 h-100 d-flex flex-column align-items-center justify-content-end gap-1" style={{ minWidth: 0 }}>
                        <span className="text-muted small font-monospace">{formatNumber(pt.value)}</span>
                        <div className="w-100 d-flex align-items-end flex-grow-1" style={{ maxWidth: 44 }}>
                          <div
                            className={`chart-bar ${isPeak ? "chart-bar-peak" : ""}`}
                            style={{ height: `${pct}%` }}
                          ></div>
                        </div>
                        <span className="small fw-semibold">{pt.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </article>
        </div>

        {/* RIGHT */}
        <div className="col-lg-4 d-flex flex-column gap-4">
          {/* Storage */}
          <article className="card card-arsip">
            <div className="card-body p-4 d-flex flex-column gap-3">
              <header className="d-flex align-items-start justify-content-between gap-3">
                <div>
                  <h2 className="h5 mb-0">Kapasitas Hardisk</h2>
                  <p className="text-muted small mb-0">
                    Total kapasitas server {formatBytesBig(diskTotal)}
                  </p>
                </div>
                <i className="bi bi-hdd text-primary fs-5"></i>
              </header>
              <div>
                <div className="progress" style={{ height: 14 }}>
                  <div className="progress-bar" style={{ width: `${usedPct}%`, background: "#780026" }} title={`Terpakai ${usedPct}%`}></div>
                  <div className="progress-bar" style={{ width: `${100 - usedPct}%`, background: "#004231" }} title={`Kosong ${100 - usedPct}%`}></div>
                </div>
                <div className="d-flex justify-content-between text-muted small font-monospace mt-1">
                  <span>{usedPct}% Terpakai</span>
                  <span>{100 - usedPct}% Kosong</span>
                </div>
              </div>
              <div className="row g-3">
                <div className="col-6">
                  <div className="p-3 rounded border h-100" style={{ background: "#fff0f0" }}>
                    <div className="d-flex align-items-center gap-2 small text-muted">
                      <span className="rounded-circle d-inline-block" style={{ width: 10, height: 10, background: "#780026" }}></span>
                      Hardisk Terpakai
                    </div>
                    <div className="h5 fw-bold mb-0 mt-1">{formatBytesBig(diskUsed)}</div>
                  </div>
                </div>
                <div className="col-6">
                  <div className="p-3 rounded border h-100" style={{ background: "#fff0f0" }}>
                    <div className="d-flex align-items-center gap-2 small text-muted">
                      <span className="rounded-circle d-inline-block" style={{ width: 10, height: 10, background: "#004231" }}></span>
                      Hardisk Kosong
                    </div>
                    <div className="h5 fw-bold mb-0 mt-1" style={{ color: "#004231" }}>{formatBytesBig(diskFree)}</div>
                  </div>
                </div>
              </div>
              <p className="text-muted small mb-0">
                File arsip aktif memakai {formatBytes(storage?.used_bytes ?? 0)} dari total pemakaian disk.
              </p>
            </div>
          </article>

          {/* Top uploaders */}
          <article className="card card-arsip">
            <div className="card-body p-4 d-flex flex-column gap-3">
              <header className="d-flex align-items-start justify-content-between gap-3">
                <div>
                  <h2 className="h5 mb-0">User Paling Banyak Upload</h2>
                  <p className="text-muted small mb-0">
                    5 pengunggah tertinggi {data?.top_uploaders_scope ?? "bulan ini"}
                  </p>
                </div>
                <i className="bi bi-bar-chart text-primary fs-5"></i>
              </header>
              <div className="d-flex flex-column gap-3">
                {(data?.top_uploaders ?? []).length === 0 && (
                  <span className="text-muted">Belum ada data unggahan.</span>
                )}
                {(data?.top_uploaders ?? []).map((u, i) => (
                  <div key={u.name}>
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                      <span className="fw-semibold small">{u.name}</span>
                      <span className="text-muted small font-monospace">
                        {formatNumber(u.uploads)} file
                      </span>
                    </div>
                    <div className="progress" style={{ height: 8 }}>
                      <div
                        className="progress-bar"
                        style={{
                          width: `${Math.max(4, Math.round((u.uploads / topMax) * 100))}%`,
                          background: UPLOADER_BAR_COLORS[i % UPLOADER_BAR_COLORS.length],
                        }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </article>

          {/* Extensions donut */}
          <article className="card card-arsip">
            <div className="card-body p-4 d-flex flex-column gap-3">
              <header className="d-flex align-items-start justify-content-between gap-3">
                <div>
                  <h2 className="h5 mb-0">Dokumen per Ekstensi</h2>
                  <p className="text-muted small mb-0">
                    Distribusi {formatNumber(extTotal)} dokumen aktif
                  </p>
                </div>
                <i className="bi bi-pie-chart text-primary fs-5"></i>
              </header>
              <div className="d-flex align-items-center gap-4">
                <div className="position-relative flex-shrink-0" style={{ width: 112, height: 112 }}>
                  <svg viewBox="0 0 36 36" className="w-100 h-100 donut-wrap" aria-label="Grafik ekstensi dokumen">
                    <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#F6DDDE" strokeWidth="4.5"></circle>
                    {donutSegments.map((s) => (
                      <circle
                        key={s.ext}
                        cx="18"
                        cy="18"
                        r="15.915"
                        fill="transparent"
                        stroke={s.color}
                        strokeWidth="4.5"
                        strokeDasharray={`${s.pct} ${100 - s.pct}`}
                        strokeDashoffset={s.offset}
                      ></circle>
                    ))}
                  </svg>
                  <div className="position-absolute top-50 start-50 translate-middle text-center">
                    <div className="fw-bold">{formatNumber(extTotal)}</div>
                    <div className="text-muted small">Total</div>
                  </div>
                </div>
                <ul className="list-unstyled flex-grow-1 mb-0 d-flex flex-column gap-2">
                  {donutSegments.map((s) => (
                    <li key={s.ext} className="d-flex align-items-center justify-content-between gap-2">
                      <span className="d-flex align-items-center gap-2">
                        <span className="rounded-circle d-inline-block flex-shrink-0" style={{ width: 10, height: 10, backgroundColor: s.color }}></span>
                        <span className="font-monospace small">{s.ext}</span>
                      </span>
                      <span className="text-muted font-monospace small">
                        {formatNumber(s.count)} ({Math.round(s.pct)}%)
                      </span>
                    </li>
                  ))}
                  {donutSegments.length === 0 && (
                    <li className="text-muted">Belum ada dokumen.</li>
                  )}
                </ul>
              </div>
            </div>
          </article>
        </div>
      </div>

      {drawer && data && <Drawer type={drawer} data={data} onClose={() => setDrawer(null)} />}
    </AppShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
