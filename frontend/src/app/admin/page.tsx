"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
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
const UPLOADER_BAR_COLORS = [
  "bg-light-primary",
  "bg-light-primary-container",
  "bg-light-secondary",
  "bg-light-tertiary",
  "bg-light-outline",
];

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
    <div className="fixed inset-0 z-50 bg-light-on-surface/40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div className="w-full max-w-xl bg-light-surface-container-lowest border-l border-light-outline-variant min-h-screen flex flex-col">
        <header className="px-6 py-4 border-b border-light-outline-variant flex items-center justify-between gap-4 bg-light-surface-container-low">
          <div>
            <h2 id="drawer-title" className="font-headline text-headline-md text-light-on-surface">{title}</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Tutup panel detail"
            onClick={onClose}
            className="inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change shrink-0"
          >
            <MsIcon name="close" size={20} />
          </button>
        </header>

        <div className="p-6 flex-1 overflow-y-auto flex flex-col gap-4">
          <div className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
            <div className="p-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center gap-2">
              <MsIcon name="search" size={18} className="text-light-on-surface-variant" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari nama file atau nama pengguna..."
                className="w-full bg-transparent border-0 p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0 focus:outline-none"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant">
                      <span className="font-label text-label-sm uppercase tracking-wider">Nama File</span>
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant">
                      <span className="font-label text-label-sm uppercase tracking-wider">Oleh User</span>
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant text-right">
                      <span className="font-label text-label-sm uppercase tracking-wider">Waktu</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant">
                        Tidak ada file atau pengguna yang cocok dengan pencarian.
                      </td>
                    </tr>
                  )}
                  {filtered.map((r: ActivityRow, i: number) => (
                    <tr key={i} className="hover:bg-light-surface-container-low transition-colors duration-state-change">
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md font-medium text-light-on-surface">{r.file_name}</span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            {r.size_bytes !== null ? formatBytes(r.size_bytes) : r.entity_type}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-light-on-surface-variant">
                        <span className="font-body text-body-md">{r.user_name}</span>
                      </td>
                      <td className="px-4 py-3 text-right text-light-on-surface-variant tabular-nums">
                        <span className="font-mono text-mono-sm">
                          {new Date(r.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <footer className="px-6 py-4 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-4">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Menampilkan {filtered.length} berkas terbaru
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
          >
            <span className="font-label text-label-lg">Tutup Panel</span>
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
      <ArsipKuShell active="dashboard">
        <div className="rounded border border-light-outline-variant bg-light-surface-container-lowest p-6 font-body text-body-md text-light-on-surface">
          Dashboard admin hanya untuk role admin dan superadmin. Kamu masuk sebagai user biasa —
          gunakan <Link href="/dashboard" className="text-light-primary font-label">dashboard utama</Link>.
        </div>
      </ArsipKuShell>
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
    { href: "/documents", icon: "cloud_upload", label: "Unggah File" },
    { href: "/albums", icon: "create_new_folder", label: "Buat Folder" },
    { href: "/admin/users", icon: "group", label: "Kelola User", superOnly: true },
    { href: "/audit-logs", icon: "history", label: "Audit Log", superOnly: true },
    { href: "/trash", icon: "restore_from_trash", label: "Pulihkan File" },
    { href: "/admin/settings", icon: "tune", label: "Atur Kuota" },
  ];

  return (
    <ArsipKuShell active="dashboard">
      {error && (
        <div className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-4 py-3 font-body text-body-md">
          Gagal memuat data dashboard: {error}
        </div>
      )}

      {/* Page Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-display-lg-mobile md:text-headline-lg text-light-on-surface">
            Ringkasan Sistem Dokumen
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Pantau aktivitas unggahan, penghapusan berkas, kapasitas hardisk, dan statistik pengguna secara langsung.
          </p>
        </div>
        <div className="flex items-center gap-2 text-light-on-surface-variant">
          <MsIcon name="schedule" size={18} />
          <span className="font-mono text-mono-sm tabular-nums">
            Pembaruan terakhir:{" "}
            {new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })},{" "}
            {new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* KPI cards */}
          <section aria-label="Ringkasan dokumen terbaru dan terhapus" className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <div
              role="button"
              tabIndex={0}
              onClick={() => data && setDrawer("uploaded")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); data && setDrawer("uploaded"); } }}
              className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col justify-between gap-4 cursor-pointer hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
            >
              <header className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded bg-light-surface-container text-light-primary flex items-center justify-center shrink-0">
                    <MsIcon name="cloud_done" size={22} />
                  </div>
                  <div>
                    <h2 className="font-title text-title-md text-light-on-surface">Dokumen Terbaru Diupload</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Unggahan hari ini / Total sistem</p>
                  </div>
                </div>
                <MsIcon name="open_in_new" size={20} className="text-light-primary shrink-0" />
              </header>
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
                  {formatNumber(data?.uploads_today ?? 0)}
                </span>
                <span className="font-headline text-headline-md text-light-on-surface-variant">
                  / {formatNumber(data?.total_files ?? 0)}
                </span>
              </div>
              <footer className="pt-3 border-t border-light-outline-variant flex items-center justify-between gap-2">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {data?.last_upload
                    ? `Terakhir oleh ${data.last_upload.user_name} (${timeAgoId(data.last_upload.created_at)})`
                    : "Belum ada unggahan"}
                </span>
                <span className="font-label text-label-sm text-light-primary shrink-0">Lihat detail</span>
              </footer>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => data && setDrawer("deleted")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); data && setDrawer("deleted"); } }}
              className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col justify-between gap-4 cursor-pointer hover:border-light-error hover:bg-light-surface-container-low transition-colors duration-state-change"
            >
              <header className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                    <MsIcon name="delete_history" size={22} />
                  </div>
                  <div>
                    <h2 className="font-title text-title-md text-light-on-surface">Dokumen Terakhir Dihapus</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Dihapus minggu ini / Total dihapus</p>
                  </div>
                </div>
                <MsIcon name="open_in_new" size={20} className="text-light-error shrink-0" />
              </header>
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
                  {formatNumber(data?.deleted_this_week ?? 0)}
                </span>
                <span className="font-headline text-headline-md text-light-on-surface-variant">
                  / {formatNumber(data?.deleted_total ?? 0)}
                </span>
              </div>
              <footer className="pt-3 border-t border-light-outline-variant flex items-center justify-between gap-2">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {data?.last_delete
                    ? `Terakhir oleh ${data.last_delete.user_name} (${timeAgoId(data.last_delete.created_at)})`
                    : "Belum ada penghapusan"}
                </span>
                <span className="font-label text-label-sm text-light-error shrink-0">Lihat detail</span>
              </footer>
            </div>
          </section>

          {/* Shortcuts */}
          <section aria-label="Shortcut menu cepat" className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">Shortcut Menu</h2>
              <span className="font-body text-body-sm text-light-on-surface-variant">Akses cepat modul admin</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 items-stretch">
              {shortcuts
                .filter((s) => !s.superOnly || user?.role === "superadmin")
                .map((s) => (
                  <Link
                    key={s.label}
                    href={s.href}
                    className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-4 flex flex-col items-center justify-center gap-2.5 text-center hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <div className="w-11 h-11 rounded bg-light-surface-container text-light-primary flex items-center justify-center">
                      <MsIcon name={s.icon} size={24} />
                    </div>
                    <span className="font-label text-label-lg text-light-on-surface">{s.label}</span>
                  </Link>
                ))}
            </div>
          </section>

          {/* Chart */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-5">
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">Grafik Aktivitas Upload</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">{PERIOD_META[period].subtitle}</p>
              </div>
              <div role="tablist" aria-label="Periode grafik upload" className="inline-flex items-center p-1 rounded bg-light-surface-container-low border border-light-outline-variant gap-1">
                {(Object.keys(PERIOD_META) as Period[]).map((p) => (
                  <button
                    key={p}
                    role="tab"
                    aria-selected={period === p}
                    onClick={() => setPeriod(p)}
                    className={
                      period === p
                        ? "px-3 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change"
                        : "px-3 py-1.5 rounded-sm text-light-on-surface-variant hover:text-light-on-surface font-label text-label-lg transition-colors duration-state-change"
                    }
                  >
                    {p === "harian" ? "Harian" : p === "bulanan" ? "Bulanan" : "Tahunan"}
                  </button>
                ))}
              </div>
            </header>

            <div className="grid grid-cols-3 gap-2 sm:gap-4 p-3 rounded bg-light-surface-container-low border border-light-outline-variant">
              <div className="flex flex-col">
                <span className="font-body text-body-sm text-light-on-surface-variant">Total Periode</span>
                <span className="font-headline text-title-md sm:text-headline-md text-light-on-surface tabular-nums">{summary.total}</span>
              </div>
              <div className="flex flex-col">
                <span className="font-body text-body-sm text-light-on-surface-variant">Rata-rata</span>
                <span className="font-headline text-title-md sm:text-headline-md text-light-on-surface tabular-nums">{summary.avg}</span>
              </div>
              <div className="flex flex-col">
                <span className="font-body text-body-sm text-light-on-surface-variant">Puncak</span>
                <span className="font-headline text-title-md sm:text-headline-md text-light-primary tabular-nums">{summary.peak}</span>
              </div>
            </div>

            <div role="tabpanel" className="w-full overflow-x-auto">
              <div className="w-full h-56 flex items-end justify-between gap-1.5 sm:gap-3 pt-6 pb-2 px-1 sm:px-2 border-b border-light-outline-variant">
                {points.map((pt) => {
                  const pct = Math.max(12, Math.round((pt.value / maxVal) * 100));
                  const isPeak = pt.value === maxVal && pt.value > 0;
                  return (
                    <div key={pt.label} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {formatNumber(pt.value)}
                      </span>
                      <div className="w-full max-w-[44px] flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-sm transition-colors duration-state-change ${isPeak ? "bg-light-primary" : "bg-light-secondary-container hover:bg-light-primary-container"}`}
                          style={{ height: `${pct}%` }}
                        ></div>
                      </div>
                      <span className="font-label text-label-sm text-light-on-surface">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </article>
        </div>

        {/* RIGHT */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Storage */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">Kapasitas Hardisk</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Total kapasitas server {formatBytesBig(diskTotal)}
                </p>
              </div>
              <MsIcon name="hard_drive" size={22} className="text-light-primary" />
            </header>
            <div className="flex flex-col gap-2">
              <div className="w-full h-3.5 rounded-full bg-light-surface-container-highest overflow-hidden flex">
                <div className="h-full bg-light-primary" style={{ width: `${usedPct}%` }} title={`Terpakai ${usedPct}%`}></div>
                <div className="h-full bg-light-tertiary" style={{ width: `${100 - usedPct}%` }} title={`Kosong ${100 - usedPct}%`}></div>
              </div>
              <div className="flex items-center justify-between font-mono text-mono-sm tabular-nums text-light-on-surface-variant">
                <span>{usedPct}% Terpakai</span>
                <span>{100 - usedPct}% Kosong</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-light-primary inline-block"></span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">Hardisk Terpakai</span>
                </div>
                <span className="font-headline text-headline-md text-light-on-surface tabular-nums">{formatBytesBig(diskUsed)}</span>
              </div>
              <div className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-light-tertiary inline-block"></span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">Hardisk Kosong</span>
                </div>
                <span className="font-headline text-headline-md text-light-tertiary tabular-nums">{formatBytesBig(diskFree)}</span>
              </div>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              File arsip aktif memakai {formatBytes(storage?.used_bytes ?? 0)} dari total pemakaian disk.
            </p>
          </article>

          {/* Top uploaders */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">User Paling Banyak Upload</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  5 pengunggah tertinggi {data?.top_uploaders_scope ?? "bulan ini"}
                </p>
              </div>
              <MsIcon name="leaderboard" size={22} className="text-light-primary" />
            </header>
            <div className="flex flex-col gap-3.5">
              {(data?.top_uploaders ?? []).length === 0 && (
                <span className="font-body text-body-md text-light-on-surface-variant">Belum ada data unggahan.</span>
              )}
              {(data?.top_uploaders ?? []).map((u, i) => (
                <div key={u.name} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-lg text-light-on-surface">{u.name}</span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {formatNumber(u.uploads)} file
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-low overflow-hidden">
                    <div
                      className={`h-full rounded-full ${UPLOADER_BAR_COLORS[i % UPLOADER_BAR_COLORS.length]}`}
                      style={{ width: `${Math.max(4, Math.round((u.uploads / topMax) * 100))}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </article>

          {/* Extensions donut */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">Dokumen per Ekstensi</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Distribusi {formatNumber(extTotal)} dokumen aktif
                </p>
              </div>
              <MsIcon name="pie_chart" size={22} className="text-light-primary" />
            </header>
            <div className="flex items-center gap-5">
              <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90" aria-label="Grafik ekstensi dokumen">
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
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-headline text-title-md text-light-on-surface tabular-nums">{formatNumber(extTotal)}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">Total</span>
                </div>
              </div>
              <ul className="flex-1 flex flex-col gap-2" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {donutSegments.map((s) => (
                  <li key={s.ext} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }}></span>
                      <span className="font-mono text-mono-sm text-light-on-surface">{s.ext}</span>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {formatNumber(s.count)} ({Math.round(s.pct)}%)
                    </span>
                  </li>
                ))}
                {donutSegments.length === 0 && (
                  <li className="font-body text-body-md text-light-on-surface-variant">Belum ada dokumen.</li>
                )}
              </ul>
            </div>
          </article>
        </div>
      </div>

      {drawer && data && <Drawer type={drawer} data={data} onClose={() => setDrawer(null)} />}
    </ArsipKuShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
