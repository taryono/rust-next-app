"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const logout = useAuthStore((s) => s.logout);

  // Navbar hanya tampil setelah login
  if (!token) return null;

  // Halaman dashboard admin (desain ArsipKu) punya header sendiri
  if (pathname === "/admin" || pathname === "/admin/settings") return null;

  const linkCls = (href: string) =>
    `nav-link${pathname === href || pathname.startsWith(href + "/") ? " active" : ""}`;

  function onLogout() {
    logout();
    router.push("/login");
  }

  return (
    <nav className="navbar navbar-expand-lg navbar-dark bg-dark">
      <div className="container">
        <Link className="navbar-brand" href="/dashboard">
          <i className="bi bi-folder2-open me-2"></i>DocManager
        </Link>
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#mainNav"
          aria-controls="mainNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>
        <div className="collapse navbar-collapse" id="mainNav">
          <ul className="navbar-nav me-auto">
            <li className="nav-item">
              <Link className={linkCls("/dashboard")} href="/dashboard">
                Dashboard
              </Link>
            </li>
            <li className="nav-item">
              <Link className={linkCls("/documents")} href="/documents">
                Dokumen
              </Link>
            </li>
            <li className="nav-item">
              <Link className={linkCls("/albums")} href="/albums">
                Album
              </Link>
            </li>
            <li className="nav-item">
              <Link className={linkCls("/gallery")} href="/gallery">
                Galeri
              </Link>
            </li>
            <li className="nav-item">
              <Link className={linkCls("/trash")} href="/trash">
                Sampah
              </Link>
            </li>
            {(user?.role === "admin" || user?.role === "superadmin") && (
              <li className="nav-item">
                <Link className="nav-link" href="/admin">
                  Dashboard Admin
                </Link>
              </li>
            )}
            {user?.role === "superadmin" && (
              <>
                <li className="nav-item">
                  <Link className={linkCls("/admin/users")} href="/admin/users">
                    Pengguna
                  </Link>
                </li>
                <li className="nav-item">
                  <Link className={linkCls("/audit-logs")} href="/audit-logs">
                    Log Audit
                  </Link>
                </li>
              </>
            )}
          </ul>
          <div className="d-flex align-items-center gap-3">
            <span className="text-light small">
              <i className="bi bi-person-circle me-1"></i>
              {user?.name}
              {user?.role && user.role !== "user" && (
                <span className="badge bg-warning text-dark ms-2">{user.role}</span>
              )}
            </span>
            <button className="btn btn-outline-light btn-sm" onClick={onLogout}>
              <i className="bi bi-box-arrow-right me-1"></i>Keluar
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
