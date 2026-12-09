import Link from "next/link";

export default function Home() {
  return (
    <main className="container py-5">
      <div className="p-5 mb-4 bg-white rounded-3 shadow-sm text-center">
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

      <div className="row g-4">
        <div className="col-md-4">
          <div className="card h-100 text-center">
            <div className="card-body">
              <i className="bi bi-file-earmark-text display-5 text-primary"></i>
              <h2 className="h5 mt-3">Dokumen</h2>
              <p className="text-muted">
                Unggah dan kelola file dokumen dengan pencarian dan unduhan cepat.
              </p>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card h-100 text-center">
            <div className="card-body">
              <i className="bi bi-collection display-5 text-success"></i>
              <h2 className="h5 mt-3">Album</h2>
              <p className="text-muted">
                Kelompokkan foto-foto kamu ke dalam album berdasarkan acara atau tema.
              </p>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card h-100 text-center">
            <div className="card-body">
              <i className="bi bi-images display-5 text-danger"></i>
              <h2 className="h5 mt-3">Galeri</h2>
              <p className="text-muted">
                Lihat semua foto dari seluruh album dalam satu tampilan galeri.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
