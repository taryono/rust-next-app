"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import { PageHeader } from "@/components/arsipku-ui";
import { useAuthStore } from "@/store/auth";
import { getStats, type Stats } from "@/lib/services";

function DashboardContent() {
  const user = useAuthStore((s) => s.user);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    getStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  const menus = [
    {
      href: "/documents",
      icon: "description",
      title: "Dokumen",
      desc: "Unggah, cari, unduh, dan kelola dokumen kamu.",
      count: stats?.documents,
      countLabel: "dokumen tersimpan",
    },
    {
      href: "/albums",
      icon: "photo_library",
      title: "Album",
      desc: "Buat album dan kelompokkan foto berdasarkan tema.",
      count: stats?.albums,
      countLabel: "album dibuat",
    },
    {
      href: "/gallery",
      icon: "gallery_thumbnail",
      title: "Galeri",
      desc: "Lihat semua foto dari seluruh album dalam satu galeri.",
      count: stats?.photos,
      countLabel: "foto di galeri",
    },
  ];

  const roleLabel =
    user?.role === "superadmin" ? "Super Admin" : user?.role === "admin" ? "Admin" : "User";

  return (
    <ArsipKuShell active="dashboard">
      <PageHeader
        title={`Halo, ${user?.name ?? ""}`}
        subtitle="Selamat datang di dashboard. Pilih menu di bawah untuk mulai mengelola dokumen, album, dan galeri kamu."
        icon="waving_hand"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {menus.map((m) => (
          <Link
            key={m.href}
            href={m.href}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col items-center gap-2 text-center hover:border-light-primary hover:shadow-[0_10px_24px_rgba(120,0,38,0.10)] transition-all duration-state-change"
          >
            <span className="w-14 h-14 rounded bg-light-surface-container text-light-primary inline-flex items-center justify-center">
              <MsIcon name={m.icon} size={30} />
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface">{m.title}</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">{m.desc}</p>
            <span className="px-3 py-1 rounded-full border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface">
              {m.count === undefined ? "…" : `${m.count} ${m.countLabel}`}
            </span>
          </Link>
        ))}
      </div>

      {(user?.role === "admin" || user?.role === "superadmin") && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            href="/admin"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex items-center gap-4 hover:border-light-primary transition-colors duration-state-change"
          >
            <span className="w-12 h-12 rounded bg-light-surface-container text-light-primary inline-flex items-center justify-center shrink-0">
              <MsIcon name="admin_panel_settings" size={26} />
            </span>
            <div>
              <div className="font-headline text-title-md text-light-on-surface">Dashboard Admin</div>
              <div className="font-body text-body-sm text-light-on-surface-variant">
                Ringkasan sistem: aktivitas upload, kapasitas disk, dan statistik arsip.
              </div>
            </div>
          </Link>
          {user?.role === "superadmin" && (
            <>
              <Link
                href="/admin/users"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex items-center gap-4 hover:border-light-primary transition-colors duration-state-change"
              >
                <span className="w-12 h-12 rounded bg-light-surface-container text-light-primary inline-flex items-center justify-center shrink-0">
                  <MsIcon name="group" size={26} />
                </span>
                <div>
                  <div className="font-headline text-title-md text-light-on-surface">Manajemen Pengguna</div>
                  <div className="font-body text-body-sm text-light-on-surface-variant">
                    Lihat semua user, ubah role, dan hapus akun.
                  </div>
                </div>
              </Link>
              <Link
                href="/audit-logs"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex items-center gap-4 hover:border-light-primary transition-colors duration-state-change"
              >
                <span className="w-12 h-12 rounded bg-light-surface-container text-light-primary inline-flex items-center justify-center shrink-0">
                  <MsIcon name="receipt_long" size={26} />
                </span>
                <div>
                  <div className="font-headline text-title-md text-light-on-surface">Log Audit</div>
                  <div className="font-body text-body-sm text-light-on-surface-variant">
                    Riwayat upload &amp; penghapusan dokumen untuk audit.
                  </div>
                </div>
              </Link>
            </>
          )}
        </div>
      )}

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-wrap items-center gap-4">
        <span className="w-12 h-12 rounded-full bg-light-surface-container-high text-light-primary inline-flex items-center justify-center shrink-0">
          <MsIcon name="account_circle" size={26} />
        </span>
        <div className="flex-1 min-w-[200px]">
          <div className="font-label text-label-lg text-light-on-surface">{user?.name}</div>
          <div className="font-body text-body-sm text-light-on-surface-variant">
            {user?.email} · terdaftar sejak{" "}
            {user ? new Date(user.created_at).toLocaleDateString("id-ID") : "-"}
          </div>
        </div>
        {user?.role && user.role !== "user" ? (
          <span className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
            {roleLabel}
          </span>
        ) : null}
        <span className="px-3 py-1 rounded-full bg-light-tertiary text-light-on-tertiary font-label text-label-sm">
          Akun aktif
        </span>
      </div>
    </ArsipKuShell>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
