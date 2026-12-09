import Link from "next/link";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";

const FEATURES = [
  {
    icon: "description",
    title: "Dokumen",
    desc: "Unggah dan kelola file dokumen dengan pencarian dan unduhan cepat.",
  },
  {
    icon: "photo_library",
    title: "Album",
    desc: "Kelompokkan foto-foto kamu ke dalam album berdasarkan acara atau tema.",
  },
  {
    icon: "gallery_thumbnail",
    title: "Galeri",
    desc: "Lihat semua foto dari seluruh album dalam satu tampilan galeri.",
  },
];

export default function Home() {
  return (
    <ArsipKuShell variant="public">
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg px-6 py-12 md:py-16 flex flex-col items-center gap-4 text-center">
        <div className="w-14 h-14 rounded bg-light-primary text-light-on-primary flex items-center justify-center">
          <MsIcon name="folder_managed" size={30} />
        </div>
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface max-w-2xl">
          Manajemen Dokumen, Album &amp; Galeri
        </h1>
        <p className="font-body text-body-md md:text-title-md text-light-on-surface-variant max-w-xl">
          Simpan dokumen penting, susun foto ke dalam album, dan tampilkan
          semuanya dalam galeri — aman di akun pribadi kamu.
        </p>
        <div className="flex flex-wrap gap-2 justify-center mt-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center px-6 py-3 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-lg"
          >
            Masuk
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center justify-center px-6 py-3 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change font-label text-label-lg"
          >
            Daftar Gratis
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {FEATURES.map((f) => (
          <article
            key={f.title}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col items-center gap-2 text-center"
          >
            <span className="w-12 h-12 rounded bg-light-surface-container text-light-primary inline-flex items-center justify-center">
              <MsIcon name={f.icon} size={26} />
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface">{f.title}</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">{f.desc}</p>
          </article>
        ))}
      </section>
    </ArsipKuShell>
  );
}
