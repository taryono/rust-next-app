import type { Metadata } from "next";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./globals.css";
import BootstrapJs from "@/components/BootstrapJs";

export const metadata: Metadata = {
  title: "ArsipKu — Manajemen Dokumen, Album & Galeri",
  description: "Aplikasi manajemen dokumen, album, dan galeri — Rust API + Next.js",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id">
      <head>
        {/* Font desain ArsipKu: Space Grotesk (judul) + Geist (isi) */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <BootstrapJs />
        {children}
      </body>
    </html>
  );
}
