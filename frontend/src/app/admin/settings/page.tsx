"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  formatBytes,
  formatBytesBig,
  formatNumber,
  getAdminSettings,
  type AdminSettingsData,
} from "@/lib/services";

function SettingsContent() {
  const user = useAuthStore((s) => s.user);
  const [settings, setSettings] = useState<AdminSettingsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAdminSettings()
      .then(setSettings)
      .catch((e) => setError(apiError(e)));
  }, []);

  const storage = settings?.storage;
  const diskTotal = storage?.disk_total_bytes ?? 0;
  const diskFree = storage?.disk_free_bytes ?? 0;
  const usedPct = diskTotal > 0 ? Math.round(((diskTotal - diskFree) / diskTotal) * 100) : 0;
  const roleLabel =
    user?.role === "superadmin" ? "Super Admin" : user?.role === "admin" ? "Admin" : "User";

  const row = (label: string, value: React.ReactNode) => (
    <div className="d-flex justify-content-between gap-3 py-1">
      <dt className="text-muted mb-0">{label}</dt>
      <dd className="fw-semibold mb-0 text-end">{value}</dd>
    </div>
  );

  return (
    <AppShell active="pengaturan">
      <section className="mb-4">
        <h1 className="h3 mb-1">Pengaturan</h1>
        <p className="text-muted mb-0">
          Konfigurasi sistem yang sedang aktif. Klik tombol di setiap kartu untuk
          mengubahnya — perubahan langsung berlaku tanpa restart server.
        </p>
      </section>

      {error && (
        <div className="alert alert-danger" role="alert">
          Gagal memuat pengaturan: {error}
        </div>
      )}

      <div className="row g-4 align-items-start mb-4">
        {/* Profil */}
        <div className="col-lg-6">
          <article className="card card-arsip h-100">
            <div className="card-body">
              <header className="d-flex align-items-center gap-3 mb-3">
                <span className="icon-tile icon-tile-sm">
                  <i className="bi bi-person-circle"></i>
                </span>
                <h2 className="h5 mb-0">Profil Admin</h2>
              </header>
              <dl className="mb-3">
                {row("Nama", user?.name)}
                {row("Email", user?.email)}
                {row("Role", <span className="text-primary" key="r">{roleLabel}</span>)}
                {row("Total pengguna terdaftar", formatNumber(settings?.total_users ?? 0))}
              </dl>
              <Link href="/admin/settings/profile" className="btn btn-primary d-inline-flex align-items-center gap-2">
                <i className="bi bi-pencil-square"></i>
                Edit Profil
              </Link>
            </div>
          </article>
        </div>

        {/* Kuota & upload */}
        <div className="col-lg-6">
          <article className="card card-arsip h-100" id="kuota">
            <div className="card-body">
              <header className="d-flex align-items-center gap-3 mb-3">
                <span className="icon-tile icon-tile-sm">
                  <i className="bi bi-sliders"></i>
                </span>
                <h2 className="h5 mb-0">Kuota &amp; Upload</h2>
              </header>
              <dl className="mb-3">
                {row("Ukuran file maksimal", `${settings?.max_upload_mb} MB`)}
                {row("Ukuran chunk upload", `${settings?.chunk_size_mb} MB`)}
                {row("File arsip terpakai", formatBytes(storage?.used_bytes ?? 0))}
                {row("Kapasitas disk server", `${formatBytesBig(diskTotal)} (${usedPct}% terpakai)`)}
              </dl>
              <Link href="/admin/settings/quota" className="btn btn-primary d-inline-flex align-items-center gap-2">
                <i className="bi bi-pie-chart"></i>
                Atur Kuota
              </Link>
            </div>
          </article>
        </div>
      </div>

      {/* Ekstensi */}
      <article className="card card-arsip">
        <div className="card-body">
          <header className="d-flex align-items-center gap-3 mb-3">
            <span className="icon-tile icon-tile-sm">
              <i className="bi bi-file-earmark"></i>
            </span>
            <div>
              <h2 className="h5 mb-0">Ekstensi yang Diizinkan</h2>
              <p className="text-muted small mb-0">Divalidasi server pada setiap upload</p>
            </div>
          </header>
          <div className="mb-3">
            <h3 className="h6 fw-semibold mb-2">Dokumen</h3>
            <div className="d-flex flex-wrap gap-2">
              {(settings?.document_extensions ?? []).map((ext) => (
                <span key={ext} className="badge bg-light text-dark border font-monospace">
                  .{ext}
                </span>
              ))}
            </div>
          </div>
          <div className="mb-3">
            <h3 className="h6 fw-semibold mb-2">Foto / Galeri</h3>
            <div className="d-flex flex-wrap gap-2">
              {(settings?.image_extensions ?? []).map((ext) => (
                <span key={ext} className="badge bg-light text-dark border font-monospace">
                  .{ext}
                </span>
              ))}
            </div>
          </div>
          <Link href="/admin/settings/extensions" className="btn btn-primary d-inline-flex align-items-center gap-2">
            <i className="bi bi-plus-slash-minus"></i>
            Kelola Ekstensi
          </Link>
        </div>
      </article>
    </AppShell>
  );
}

export default function AdminSettingsPage() {
  return (
    <AuthGuard>
      <SettingsContent />
    </AuthGuard>
  );
}
