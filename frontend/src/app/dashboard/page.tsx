"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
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
      color: "text-primary",
      title: "Dokumen",
      desc: "Unggah, cari, unduh, dan kelola dokumen kamu.",
      count: stats?.documents,
      countLabel: "dokumen tersimpan",
    },
    {
      href: "/albums",
      icon: "bi-collection",
      color: "text-success",
      title: "Album",
      desc: "Buat album dan kelompokkan foto berdasarkan tema.",
      count: stats?.albums,
      countLabel: "album dibuat",
    },
    {
      href: "/gallery",
      icon: "bi-images",
      color: "text-danger",
      title: "Galeri",
      desc: "Lihat semua foto dari seluruh album dalam satu galeri.",
      count: stats?.photos,
      countLabel: "foto di galeri",
    },
  ];

  return (
    <main className="container py-4">
      <div className="mb-4">
        <h1 className="h3 mb-1">Halo, {user?.name} 👋</h1>
        <p className="text-muted mb-0">
          Selamat datang di dashboard. Pilih menu di bawah untuk mulai mengelola
          dokumen, album, dan galeri kamu.
        </p>
      </div>

      <div className="row g-4">
        {menus.map((m) => (
          <div className="col-md-4" key={m.href}>
            <Link href={m.href} className="card card-menu h-100">
              <div className="card-body text-center py-4">
                <i className={`bi ${m.icon} display-4 ${m.color}`}></i>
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

      {user?.role === "superadmin" && (
        <div className="row g-4 mt-1">
          <div className="col-md-6">
            <Link href="/admin/users" className="card card-menu h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <i className="bi bi-people display-5 text-warning"></i>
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
            <Link href="/audit-logs" className="card card-menu h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <i className="bi bi-journal-text display-5 text-info"></i>
                <div>
                  <div className="fw-semibold">Log Audit</div>
                  <div className="text-muted small">
                    Riwayat upload &amp; penghapusan dokumen untuk audit.
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </div>
      )}

      <div className="card mt-4">
        <div className="card-body d-flex flex-wrap align-items-center gap-3">
          <i className="bi bi-person-circle display-6 text-secondary"></i>
          <div className="flex-grow-1">
            <div className="fw-semibold">{user?.name}</div>
            <div className="text-muted small">
              {user?.email} · terdaftar sejak{" "}
              {user ? new Date(user.created_at).toLocaleDateString("id-ID") : "-"}
            </div>
          </div>
          {user?.role && user.role !== "user" ? (
            <span className="badge bg-warning text-dark">{user.role}</span>
          ) : null}
          <span className="badge bg-success">Akun aktif</span>
        </div>
      </div>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
