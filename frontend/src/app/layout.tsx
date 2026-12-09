import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ArsipKu — Manajemen Dokumen, Album & Galeri",
  description: "Aplikasi manajemen dokumen, album, dan galeri — Rust API + Next.js",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
