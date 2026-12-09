import Link from "next/link";
import AppShell from "@/components/AppShell";

const FEATURES = [
  {
    icon: "bi-file-earmark-text",
    title: "Dokumen",
    desc: "Unggah dan kelola file dokumen dengan pencarian dan unduhan cepat.",
  },
  {
    icon: "bi-collection",
    title: "Album",
    desc: "Kelompokkan foto-foto kamu ke dalam album berdasarkan acara atau tema.",
  },
  {
    icon: "bi-images",
    title: "Galeri",
    desc: "Lihat semua foto dari seluruh album dalam satu tampilan galeri.",
  },
];

export default function Home() {
  return (
    <AppShell variant="public">
      <div className="card card-arsip text-center mb-4">
        <div className="card-body py-5 px-4">
          <span className="brand-badge mb-3" style={{ width: 56, height: 56, fontSize: "1.6rem" }}>
            <i className="bi bi-folder2-open"></i>
          </span>
          <h1 className="display-6 fw-bold">Manajemen Dokumen, Album &amp; Galeri</h1>
          <p className="lead text-muted mx-auto" style={{ maxWidth: 640 }}>
            Simpan dokumen penting, susun foto ke dalam album, dan tampilkan
            semuanya dalam galeri — aman di akun pribadi kamu.
          </p>
          <div className="d-flex gap-2 justify-content-center">
            <Link href="/login" className="btn btn-primary btn-lg">
              Masuk
            </Link>
            <Link href="/register" className="btn btn-outline-secondary btn-lg">
              Daftar Gratis
            </Link>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {FEATURES.map((f) => (
          <div className="col-md-4" key={f.title}>
            <div className="card card-arsip h-100 text-center">
              <div className="card-body">
                <span className="icon-tile">
                  <i className={`bi ${f.icon}`}></i>
                </span>
                <h2 className="h5 mt-3">{f.title}</h2>
                <p className="text-muted mb-0">{f.desc}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
