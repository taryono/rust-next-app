import type { Metadata } from "next";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./globals.css";
import { Suspense } from "react";
import BootstrapJs from "@/components/BootstrapJs";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Manajemen Dokumen, Album & Galeri",
  description: "Aplikasi manajemen dokumen, album, dan galeri — Rust API + Next.js",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id">
      <body>
        <BootstrapJs />
        <Suspense fallback={null}>
          <Navbar />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
