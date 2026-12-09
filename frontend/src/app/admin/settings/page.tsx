"use client";

import { useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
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

  return (
    <ArsipKuShell active="pengaturan">
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-display-lg-mobile md:text-headline-lg text-light-on-surface">Pengaturan</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Konfigurasi sistem yang sedang aktif. Nilai berasal dari server dan file <span className="font-mono text-mono-sm">backend/.env</span>.
        </p>
      </section>

      {error && (
        <div className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-4 py-3 font-body text-body-md">
          Gagal memuat pengaturan: {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Profil */}
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-4">
          <header className="flex items-center gap-3">
            <div className="w-10 h-10 rounded bg-light-surface-container text-light-primary flex items-center justify-center">
              <MsIcon name="account_circle" size={22} />
            </div>
            <h2 className="font-headline text-headline-md text-light-on-surface">Profil Admin</h2>
          </header>
          <dl className="flex flex-col gap-3">
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">Nama</dt>
              <dd className="font-label text-label-lg text-light-on-surface">{user?.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">Email</dt>
              <dd className="font-label text-label-lg text-light-on-surface">{user?.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">Role</dt>
              <dd className="font-label text-label-lg text-light-primary">{roleLabel}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">Total pengguna terdaftar</dt>
              <dd className="font-label text-label-lg text-light-on-surface">{formatNumber(settings?.total_users ?? 0)}</dd>
            </div>
          </dl>
        </article>

        {/* Kuota & upload */}
        <article id="kuota" className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-4">
          <header className="flex items-center gap-3">
            <div className="w-10 h-10 rounded bg-light-surface-container text-light-primary flex items-center justify-center">
              <MsIcon name="tune" size={22} />
            </div>
            <h2 className="font-headline text-headline-md text-light-on-surface">Kuota &amp; Upload</h2>
          </header>
          <dl className="flex flex-col gap-3">
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">Ukuran file maksimal</dt>
              <dd className="font-label text-label-lg text-light-on-surface">{settings?.max_upload_mb} MB</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">Ukuran chunk upload</dt>
              <dd className="font-label text-label-lg text-light-on-surface">{settings?.chunk_size_mb} MB</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">File arsip terpakai</dt>
              <dd className="font-label text-label-lg text-light-on-surface">{formatBytes(storage?.used_bytes ?? 0)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-body text-body-md text-light-on-surface-variant">Kapasitas disk server</dt>
              <dd className="font-label text-label-lg text-light-on-surface">
                {formatBytesBig(diskTotal)} ({usedPct}% terpakai)
              </dd>
            </div>
          </dl>
          <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Untuk mengubah kuota, edit <span className="font-mono text-mono-sm">MAX_UPLOAD_MB</span> di{" "}
              <span className="font-mono text-mono-sm">backend/.env</span> lalu restart backend. Daftar ekstensi
              yang diizinkan diatur di kode backend (<span className="font-mono text-mono-sm">src/files.rs</span>).
            </p>
          </div>
        </article>
      </div>

      {/* Ekstensi */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-4">
        <header className="flex items-center gap-3">
          <div className="w-10 h-10 rounded bg-light-surface-container text-light-primary flex items-center justify-center">
            <MsIcon name="draft" size={22} />
          </div>
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">Ekstensi yang Diizinkan</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">Divalidasi server pada setiap upload</p>
          </div>
        </header>
        <div>
          <h3 className="font-label text-label-lg text-light-on-surface mb-2">Dokumen</h3>
          <div className="flex flex-wrap gap-1.5">
            {(settings?.document_extensions ?? []).map((ext) => (
              <span key={ext} className="px-2.5 py-1 rounded-full bg-light-surface-container font-mono text-mono-sm text-light-on-surface">
                .{ext}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="font-label text-label-lg text-light-on-surface mb-2">Foto / Galeri</h3>
          <div className="flex flex-wrap gap-1.5">
            {(settings?.image_extensions ?? []).map((ext) => (
              <span key={ext} className="px-2.5 py-1 rounded-full bg-light-surface-container font-mono text-mono-sm text-light-on-surface">
                .{ext}
              </span>
            ))}
          </div>
        </div>
      </article>
    </ArsipKuShell>
  );
}

export default function AdminSettingsPage() {
  return (
    <AuthGuard>
      <SettingsContent />
    </AuthGuard>
  );
}
