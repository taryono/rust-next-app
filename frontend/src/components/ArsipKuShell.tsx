"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";

/**
 * Kerangka semua halaman sesuai desain ArsipKu (Tailwind + Material Symbols).
 * Tailwind Play dimuat lokal dari /public dengan konfigurasi tema yang sama
 * persis dengan file desain; preflight dimatikan agar reset Tailwind tidak
 * mengganggu elemen dasar. Font juga disajikan lokal dari /public/fonts.
 */
const TAILWIND_CONFIG = {
  corePlugins: { preflight: false },
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        accent: "#E11D48",
        success: "#15803D",
        warning: "#B45309",
        "light-primary": "#780026",
        "light-on-primary": "#FFFFFF",
        "light-primary-container": "#9F1239",
        "light-on-primary-container": "#FFADB6",
        "light-secondary": "#944651",
        "light-on-secondary": "#FFFFFF",
        "light-secondary-container": "#FF9DA8",
        "light-on-secondary-container": "#7A313C",
        "light-tertiary": "#004231",
        "light-on-tertiary": "#FFFFFF",
        "light-tertiary-container": "#005C45",
        "light-on-tertiary-container": "#88D2B5",
        "light-error": "#BA1A1A",
        "light-on-error": "#FFFFFF",
        "light-error-container": "#FFDAD6",
        "light-on-error-container": "#93000A",
        "light-background": "#FFF8F7",
        "light-on-background": "#251819",
        "light-surface": "#FFF8F7",
        "light-surface-dim": "#EDD4D5",
        "light-surface-bright": "#FFF8F7",
        "light-surface-container-lowest": "#FFFFFF",
        "light-surface-container-low": "#FFF0F0",
        "light-surface-container": "#FFE9EA",
        "light-surface-container-high": "#FCE2E3",
        "light-surface-container-highest": "#F6DDDE",
        "light-on-surface": "#251819",
        "light-surface-variant": "#FDDADC",
        "light-on-surface-variant": "#594143",
        "light-outline": "#8C7072",
        "light-outline-variant": "#E0BEC1",
        "light-inverse-surface": "#3C2C2E",
        "light-inverse-on-surface": "#FFECED",
        "light-inverse-primary": "#FFB2BA",
      },
      borderRadius: { sm: "4px", DEFAULT: "8px", md: "12px", lg: "16px", full: "9999px" },
      fontFamily: {
        display: ['"Space Grotesk"', "sans-serif"],
        headline: ['"Space Grotesk"', "sans-serif"],
        title: ['"Geist"', "sans-serif"],
        body: ['"Geist"', "sans-serif"],
        label: ['"Geist"', "sans-serif"],
        mono: ['"Geist Mono"', "monospace"],
      },
      fontSize: {
        "display-lg": ["36px", { lineHeight: "42px", letterSpacing: "-0.5px", fontWeight: "700" }],
        "display-lg-mobile": ["28px", { lineHeight: "34px", letterSpacing: "-0.25px", fontWeight: "700" }],
        "headline-lg": ["24px", { lineHeight: "30px", letterSpacing: "-0.25px", fontWeight: "700" }],
        "headline-md": ["20px", { lineHeight: "26px", letterSpacing: "-0.1px", fontWeight: "600" }],
        "title-md": ["16px", { lineHeight: "22px", letterSpacing: "0px", fontWeight: "600" }],
        "body-md": ["14px", { lineHeight: "20px", letterSpacing: "0px", fontWeight: "400" }],
        "body-sm": ["12px", { lineHeight: "16px", letterSpacing: "0px", fontWeight: "400" }],
        "label-lg": ["14px", { lineHeight: "20px", letterSpacing: "0px", fontWeight: "600" }],
        "label-sm": ["11px", { lineHeight: "16px", letterSpacing: "0.2px", fontWeight: "600" }],
        "mono-sm": ["12px", { lineHeight: "16px", letterSpacing: "0px", fontWeight: "500" }],
      },
      transitionDuration: { "state-change": "120ms", "surface-enter": "220ms", "surface-exit": "150ms" },
      transitionTimingFunction: {
        "state-change": "ease-out",
        "surface-enter": "cubic-bezier(0.2, 0, 0, 1)",
        "surface-exit": "cubic-bezier(0.3, 0, 1, 1)",
      },
    },
  },
};

let tailwindLoading: Promise<void> | null = null;

function loadTailwind(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if ((window as unknown as { __arsipkuTailwind?: boolean }).__arsipkuTailwind) {
    return Promise.resolve();
  }
  if (tailwindLoading) return tailwindLoading;
  tailwindLoading = new Promise((resolve) => {
    const w = window as unknown as { tailwind?: unknown; __arsipkuTailwind?: boolean };
    w.tailwind = { config: TAILWIND_CONFIG };
    const script = document.createElement("script");
    // Tailwind Play disajikan lokal dari /public agar tidak tergantung CDN eksternal
    script.src = "/tailwind-play.js";
    script.onload = () => {
      const tw = (window as unknown as { tailwind?: { config?: unknown } }).tailwind;
      if (tw) tw.config = TAILWIND_CONFIG;
      w.__arsipkuTailwind = true;
      resolve();
    };
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
  return tailwindLoading;
}

export type ArsipKuNav =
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
  key: ArsipKuNav;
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

export default function ArsipKuShell({
  active,
  variant = "app",
  children,
}: {
  active?: ArsipKuNav;
  variant?: "app" | "public";
  children: React.ReactNode;
}) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadTailwind().then(() => setReady(true));
  }, []);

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

  const navCls = (isActive: boolean) =>
    isActive
      ? "px-3 py-2 rounded bg-light-surface-container text-light-primary font-label text-label-lg transition-colors duration-state-change whitespace-nowrap"
      : "px-3 py-2 rounded text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low font-label text-label-lg transition-colors duration-state-change whitespace-nowrap";

  return (
    <div className="arsipku min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body antialiased">
      {/* Font: Google Fonts sebagai sumber utama, file lokal di /public/fonts sebagai cadangan */}
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link
        href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@500&family=Geist:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap"
        rel="stylesheet"
      />
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
        rel="stylesheet"
      />
      <link href="/fonts/fonts.css" rel="stylesheet" />
      <style>{`
        .arsipku .material-symbols-outlined { display:inline-block; width:1em; height:1em; line-height:1 !important; box-sizing:content-box; overflow:hidden; white-space:nowrap; direction:ltr; vertical-align:middle; font-family:"Material Symbols Outlined"; font-weight:normal; font-style:normal; letter-spacing:normal; text-transform:none; word-wrap:normal; -webkit-font-smoothing:antialiased; }
        .arsipku h1, .arsipku h2, .arsipku h3, .arsipku p { margin: 0; }
        .arsipku a { text-decoration: none; color: inherit; }
        .arsipku button { font-family: inherit; }
        .arsipku input, .arsipku select, .arsipku textarea { font-family: inherit; }
      `}</style>

      <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link href={variant === "app" ? "/dashboard" : "/"} className="flex items-center gap-2.5 rounded shrink-0">
              <div className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">folder_managed</span>
              </div>
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-light-on-surface leading-none">ArsipKu</span>
                <span className="font-body text-body-sm text-light-on-surface-variant leading-tight">Admin Dokumen</span>
              </div>
            </Link>

            {variant === "app" && (
              <nav aria-label="Navigasi utama" className="hidden lg:flex items-center gap-0.5 overflow-x-auto">
                {items.map((i) => (
                  <Link key={i.key} href={i.href} aria-current={active === i.key ? "page" : undefined} className={navCls(active === i.key)}>
                    {i.label}
                  </Link>
                ))}
              </nav>
            )}
          </div>

          {variant === "app" ? (
            <div className="flex items-center gap-3 shrink-0">
              <Link
                href="/documents"
                className="hidden sm:inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span>
                <span className="font-label text-label-lg">Unggah Dokumen</span>
              </Link>

              <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-light-outline-variant">
                <div className="w-8 h-8 rounded-full bg-light-surface-container-high text-light-primary flex items-center justify-center font-headline text-label-lg">
                  {initials}
                </div>
                <div className="hidden xl:flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface leading-none">{user?.name}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant leading-tight">{roleLabel}</span>
                </div>
                <button
                  type="button"
                  title="Keluar"
                  onClick={() => {
                    logout();
                    router.push("/login");
                  }}
                  className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
                </button>
              </div>

              <button
                type="button"
                aria-label="Buka menu navigasi"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((v) => !v)}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {mobileOpen ? "close" : "menu"}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <Link href="/login" className={navCls(false)}>
                Masuk
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-lg"
              >
                Daftar Gratis
              </Link>
            </div>
          )}
        </div>

        {variant === "app" && mobileOpen && (
          <nav aria-label="Navigasi mobile" className="lg:hidden border-t border-light-outline-variant bg-light-surface-container-lowest px-4 py-3">
            <div className="flex flex-col gap-1">
              {items.map((i) => (
                <Link
                  key={i.key}
                  href={i.href}
                  aria-current={active === i.key ? "page" : undefined}
                  className={`px-3 py-2.5 rounded font-label text-label-lg ${active === i.key ? "bg-light-surface-container text-light-primary" : "text-light-on-surface-variant hover:bg-light-surface-container-low"}`}
                >
                  {i.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  logout();
                  router.push("/login");
                }}
                className="px-3 py-2.5 rounded text-left font-label text-label-lg text-light-error hover:bg-light-surface-container-low"
              >
                Keluar
              </button>
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 md:px-6 py-6 md:py-8 flex flex-col gap-6">
        {ready ? (
          children
        ) : (
          <div className="flex items-center justify-center py-24">
            <span className="font-body text-body-md text-light-on-surface-variant">Memuat…</span>
          </div>
        )}
      </main>
    </div>
  );
}

export function MsIcon({ name, size = 20, className = "" }: { name: string; size?: number; className?: string }) {
  return (
    <span className={`material-symbols-outlined ${className}`} style={{ fontSize: size }} aria-hidden="true">
      {name}
    </span>
  );
}
