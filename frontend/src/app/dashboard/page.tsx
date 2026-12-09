"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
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
      icon: "bi-file-earmark-text",
      title: "Dokumen",
      desc: "Unggah, cari, unduh, dan kelola dokumen kamu.",
      count: stats?.documents,
      countLabel: "dokumen tersimpan",
    },
    {
      href: "/albums",
      icon: "bi-collection",
      title: "Album",
      desc: "Buat album dan kelompokkan foto berdasarkan tema.",
      count: stats?.albums,
      countLabel: "album dibuat",
    },
    {
      href: "/gallery",
      icon: "bi-images",
      title: "Galeri",
      desc: "Lihat semua foto dari seluruh album dalam satu galeri.",
      count: stats?.photos,
      countLabel: "foto di galeri",
    },
  ];

  const roleLabel =
    user?.role === "superadmin" ? "Super Admin" : user?.role === "admin" ? "Admin" : "User";

  return (
    <AppShell active="dashboard">
      <PageHeader
        title={`Halo, ${user?.name ?? ""}`}
        subtitle="Selamat datang di dashboard. Pilih menu di bawah untuk mulai mengelola dokumen, album, dan galeri kamu."
        icon="bi-emoji-smile"
      />

      <div className="row g-4 mb-4">
        {menus.map((m) => (
          <div className="col-md-4" key={m.href}>
            <Link href={m.href} className="card card-arsip card-menu h-100">
              <div className="card-body text-center py-4">
                <span className="icon-tile" style={{ width: 56, height: 56, fontSize: "1.7rem" }}>
                  <i className={`bi ${m.icon}`}></i>
                </span>
                <h2 className="h5 mt-3">{m.title}</h2>
                <p className="text-muted small">{m.desc}</p>
                <span className="badge bg-light text-dark border">
                  {m.count === undefined ? "…" : `${m.count} ${m.countLabel}`}
                </span>
              </div>
            </Link>
          </div>
        ))}
      </div>

      {(user?.role === "admin" || user?.role === "superadmin") && (
        <div className="row g-4 mb-4">
          <div className="col-md-6">
            <Link href="/admin" className="card card-arsip card-menu h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <span className="icon-tile">
                  <i className="bi bi-speedometer2"></i>
                </span>
                <div>
                  <div className="fw-semibold">Dashboard Admin</div>
                  <div className="text-muted small">
                    Ringkasan sistem: aktivitas upload, kapasitas disk, dan statistik arsip.
                  </div>
                </div>
              </div>
            </Link>
          </div>
          {user?.role === "superadmin" && (
            <>
              <div className="col-md-6">
                <Link href="/admin/users" className="card card-arsip card-menu h-100">
                  <div className="card-body d-flex align-items-center gap-3">
                    <span className="icon-tile">
                      <i className="bi bi-people"></i>
                    </span>
                    <div>
                      <div className="fw-semibold">Manajemen Pengguna</div>
                      <div className="text-muted small">
                        Lihat semua user, ubah role, dan hapus akun.
                      </div>
                    </div>
                  </div>
                </Link>
              </div>
              <div className="col-md-6">
                <Link href="/audit-logs" className="card card-arsip card-menu h-100">
                  <div className="card-body d-flex align-items-center gap-3">
                    <span className="icon-tile">
                      <i className="bi bi-journal-text"></i>
                    </span>
                    <div>
                      <div className="fw-semibold">Log Audit</div>
                      <div className="text-muted small">
                        Riwayat upload &amp; penghapusan dokumen untuk audit.
                      </div>
                    </div>
                  </div>
                </Link>
              </div>
            </>
          )}
        </div>
      )}

      <div className="card card-arsip">
        <div className="card-body d-flex flex-wrap align-items-center gap-3">
          <span className="icon-tile rounded-circle">
            <i className="bi bi-person-circle"></i>
          </span>
          <div className="flex-grow-1">
            <div className="fw-semibold">{user?.name}</div>
            <div className="text-muted small">
              {user?.email} · terdaftar sejak{" "}
              {user ? new Date(user.created_at).toLocaleDateString("id-ID") : "-"}
            </div>
          </div>
          {user?.role && user.role !== "user" ? (
            <span className="badge bg-primary">{roleLabel}</span>
          ) : null}
          <span className="badge bg-success">Akun aktif</span>
        </div>
      </div>
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
