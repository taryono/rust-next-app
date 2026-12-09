"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";

/**
 * Kerangka semua halaman: top menu (header) sesuai desain ArsipKu,
 * diimplementasikan dengan Bootstrap 5 (navbar + collapse untuk mobile).
 */
export type AppNav =
  | "dashboard"
  | "dokumen"
  | "album"
  | "galeri"
  | "sampah"
  | "admin"
  | "aktivitas"
  | "pengguna"
  | "pengaturan";

type NavItem = {
  key: AppNav;
  label: string;
  href: string;
  minRole?: "admin" | "superadmin";
};

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard" },
  { key: "dokumen", label: "Dokumen", href: "/documents" },
  { key: "album", label: "Album", href: "/albums" },
  { key: "galeri", label: "Galeri", href: "/gallery" },
  { key: "sampah", label: "Sampah", href: "/trash" },
  { key: "admin", label: "Admin", href: "/admin", minRole: "admin" },
  { key: "aktivitas", label: "Log Aktivitas", href: "/audit-logs", minRole: "superadmin" },
  { key: "pengguna", label: "Pengguna", href: "/admin/users", minRole: "superadmin" },
  { key: "pengaturan", label: "Pengaturan", href: "/admin/settings", minRole: "admin" },
];

function roleRank(role?: string) {
  return role === "superadmin" ? 2 : role === "admin" ? 1 : 0;
}

export default function AppShell({
  active,
  variant = "app",
  children,
}: {
  active?: AppNav;
  variant?: "app" | "public";
  children: React.ReactNode;
}) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const router = useRouter();

  const initials = (user?.name ?? "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const roleLabel =
    user?.role === "superadmin" ? "Super Admin" : user?.role === "admin" ? "Admin" : "User";
  const items = NAV_ITEMS.filter(
    (i) => !i.minRole || roleRank(user?.role) >= roleRank(i.minRole)
  );

  function onLogout() {
    logout();
    router.push("/login");
  }

  return (
    <div className="d-flex flex-column min-vh-100">
      <header className="app-header sticky-top">
        <nav className="navbar navbar-expand-lg py-2">
          <div className="container-fluid shell-container px-3 px-md-4">
            <Link
              href={variant === "app" ? "/dashboard" : "/"}
              className="navbar-brand d-flex align-items-center gap-2 me-3"
            >
              <span className="brand-badge">
                <i className="bi bi-folder2-open"></i>
              </span>
              <span className="d-flex flex-column">
                <span className="brand-name">ArsipKu</span>
                <span className="brand-sub">Admin Dokumen</span>
              </span>
            </Link>

            {variant === "app" && (
              <>
                <button
                  className="navbar-toggler"
                  type="button"
                  data-bs-toggle="collapse"
                  data-bs-target="#topMenu"
                  aria-controls="topMenu"
                  aria-expanded="false"
                  aria-label="Buka menu navigasi"
                >
                  <span className="navbar-toggler-icon"></span>
                </button>

                <div className="collapse navbar-collapse" id="topMenu">
                  <ul className="navbar-nav me-auto mb-2 mb-lg-0 gap-lg-1">
                    {items.map((i) => (
                      <li className="nav-item" key={i.key}>
                        <Link
                          href={i.href}
                          className={`nav-link ${active === i.key ? "active" : ""}`}
                          aria-current={active === i.key ? "page" : undefined}
                        >
                          {i.label}
                        </Link>
                      </li>
                    ))}
                  </ul>

                  <div className="d-flex align-items-center gap-3 flex-wrap">
                    <Link href="/documents" className="btn btn-primary d-none d-sm-inline-flex align-items-center gap-2">
                      <i className="bi bi-upload"></i>
                      <span>Unggah Dokumen</span>
                    </Link>
                    <div className="d-flex align-items-center gap-2 ps-lg-3 border-start">
                      <span className="user-avatar">{initials}</span>
                      <span className="d-none d-xl-flex flex-column lh-1">
                        <span className="fw-semibold small">{user?.name}</span>
                        <span className="text-muted small">{roleLabel}</span>
                      </span>
                      <button
                        type="button"
                        title="Keluar"
                        onClick={onLogout}
                        className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center justify-content-center"
                        style={{ width: 36, height: 36 }}
                      >
                        <i className="bi bi-box-arrow-right"></i>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {variant === "public" && (
              <div className="d-flex align-items-center gap-2 ms-auto">
                <Link href="/login" className="nav-link">
                  Masuk
                </Link>
                <Link href="/register" className="btn btn-primary">
                  Daftar Gratis
                </Link>
              </div>
            )}
          </div>
        </nav>
      </header>

      <main className="flex-grow-1 w-100 mx-auto px-3 px-md-4 py-4 py-md-5 shell-container">
        {children}
      </main>
    </div>
  );
}
