# DocManager — Manajemen Dokumen, Album & Galeri

Aplikasi manajemen dokumen, album, dan galeri berbasis role (superadmin / admin / user):

- **Backend** — Rust, Actix Web, MySQL (sqlx), autentikasi JWT + hashing password Argon2, upload file (multipart) disajikan dari `/uploads`
- **Frontend** — Next.js (App Router, TypeScript) dengan desain **ArsipKu** yang diimplementasikan memakai **Bootstrap 5 + Bootstrap Icons** (tema marun via variabel CSS Bootstrap di `src/app/globals.css` — header/top menu yang sama di semua halaman), axios, zustand (auth store persisten)

Akses dibatasi berdasarkan role: user biasa hanya mengakses datanya sendiri,
admin bisa melihat data semua user, superadmin mengelola semuanya.
Dashboard setelah login menampilkan menu berupa card (Dokumen, Album, Galeri)
lengkap dengan jumlah isi masing-masing dari endpoint `/api/stats`.

## Tipe File yang Didukung (Dokumen)

- Dokumen & kantor: `.pdf .doc .docx .xls .xlsx .csv .ppt .pptx .txt .rtf .md .odt .ods .odp`
- Gambar: `.jpg .jpeg .png .tif .tiff .bmp .gif .webp` (galeri/foto hanya menerima gambar)
- Arsip & data: `.zip .rar .7z .json .xml .html`
- Media: `.mp3 .wav .mp4 .mov .avi`

Setiap dokumen otomatis berkategori (document/image/archive/data/audio/video) dan
bisa difilter per kategori di halaman Dokumen. Batas ukuran diatur lewat
`MAX_UPLOAD_MB` di `backend/.env` (default 100 MB).

## Role & Akses

| Role | Akses |
|---|---|
| `superadmin` | Semua data semua user, manajemen user (ubah role/hapus), log audit |
| `admin` | Melihat konten semua user (read-only untuk milik orang lain) |
| `user` | Hanya data milik sendiri |

**Menjadi superadmin:** user pertama yang mendaftar otomatis menjadi superadmin.
Alternatifnya, isi `SUPERADMIN_EMAILS` di `backend/.env` — akun dengan email itu
dipromosikan saat startup & login. Superadmin mengubah role user lain dari halaman
**Pengguna**; perubahan role berlaku setelah user tersebut login ulang.

Role disimpan di tabel `roles` dan penugasannya di pivot `user_roles` — satu user
bisa memegang banyak role sekaligus. Kolom `users.role` dipertahankan sebagai
**role utama** (prioritas tertinggi: superadmin > admin > user > role kustom) untuk
JWT dan pemeriksaan izin. Superadmin mengelola semuanya dari halaman **Pengguna**
(`/admin/users`): CRUD role (role bawaan tidak bisa dihapus/diubah namanya) dan
CRUD user (buat user baru, edit nama/email/roles, hapus). Menu **Pengguna** di top
menu hanya tampil untuk superadmin.

## Folder / Direktori Dokumen

Superadmin mengelola folder dokumen di halaman **Album** (bagian "Buat Folder
Baru", hanya tampil untuk superadmin — role lain tidak melihatnya):

- **Detail Direktori**: nama folder, lokasi induk (folder bisa bersarang,
  path tampil sebagai `/Keuangan/2026`), batas kuota (GB), dan role yang
  diizinkan ("divisi"). Kosongkan role bila folder boleh diakses semua user.
- **Struktur Direktori**: daftar semua folder + jumlah file & ukuran; klik
  folder untuk melihat subfolder dan semua file di dalamnya.
- **Aturan akses**: folder terbatas hanya muncul untuk user yang memegang
  salah satu role yang diizinkan — di daftar folder, isi folder, pilihan
  "Folder Tujuan" saat upload, dan daftar dokumen. Superadmin selalu punya
  akses. Upload ke folder yang kuotanya penuh ditolak (error `file_too_large`).
- Menghapus folder tidak menghapus dokumennya — dokumen menjadi tanpa folder.
- Endpoint: `GET/POST /api/folders`, `PUT/DELETE /api/folders/{id}`,
  `GET /api/folders/{id}/contents` (CRUD khusus superadmin).

## Pengaturan (Profil, Kuota, Ekstensi)

Halaman **Pengaturan** (`/admin/settings`, admin & superadmin) kini punya
tombol di setiap kartu menuju halaman CRUD tersendiri — semua perubahan
tersimpan di tabel `app_settings` (migrasi 007) dan **langsung berlaku tanpa
restart** (menimpa default env `MAX_UPLOAD_MB` dan daftar ekstensi bawaan):

- **Edit Profil** (`/admin/settings/profile`): user mengubah nama, email, dan
  kata sandi sendiri (wajib sandi lama; email harus unik) — `PUT /api/auth/profile`.
- **Atur Kuota** (`/admin/settings/quota`): sesuai desain "Atur Kuota
  Penyimpanan" — kartu Alokasi Kuota Divisi menampilkan kapasitas hardisk
  server (statvfs), pemakaian per folder induk/divisi (termasuk subfolder),
  dan input kuota GB per divisi; **total alokasi divisi dibatasi maks 80%
  kapasitas disk** (divalidasi UI + server). Kartu Kebijakan Sistem: maksimal
  ukuran per file (MB), peringatan kapasitas penuh (%), masa simpan sampah
  (hari — item Sampah melewati retensi dihapus permanen otomatis saat daftar
  sampah dibuka). Endpoint: `GET /api/admin/storage`,
  `PUT /api/admin/storage/quotas`, `PUT /api/admin/storage/policy`.
- **Kelola Ekstensi** (`/admin/settings/extensions`): tambah/hapus ekstensi
  dokumen & foto yang diizinkan; validasi upload (chunked maupun multipart)
  memakai daftar efektif ini. Endpoint: `GET/PUT /api/admin/extensions`.
- `GET /api/config` memberi batas upload efektif ke frontend agar validasi
  sisi klien mengikuti kebijakan terbaru.

## Upload Chunked & Error Handling

Upload dari UI berjalan **per potongan (chunk) 2 MB** agar file besar tidak berat dan
tidak mudah gagal: `init` (server mengecek ekstensi yang diizinkan dan kapasitas
maksimal `MAX_UPLOAD_MB`) → chunk dikirim berurutan satu per satu → `complete`
(server memverifikasi total ukuran sebelum file disimpan). Frontend menampilkan
**progress bar** (persentase, byte terkirim, chunk ke-berapa) dengan tombol Batal,
dan setelah sukses menampilkan **preview file** (gambar/video/audio/PDF langsung
bisa dilihat/diputar, tipe lain berupa kartu file + tombol download).

Semua error API berbentuk JSON terstruktur `{ "error": "...", "code": "..." }`,
misalnya `unsupported_file_type` (400), `file_too_large` (413), `bad_request`,
`unauthorized`, `forbidden`, `not_found`, `conflict`. Endpoint multipart lama
(`POST /api/documents`, `POST /api/albums/{id}/photos`) tetap tersedia untuk
pemakaian API langsung.

## Log Audit

Semua proses upload & penghapusan (dokumen, foto, album) serta perubahan role dan
penghapusan user dicatat ke tabel `audit_logs` (siapa, kapan, aksi, entitas, detail).
Superadmin membacanya di halaman **Log Audit** atau endpoint `GET /api/audit-logs`.

## Struktur

```
rust-next-app/
├── backend/            # Rust API (Actix Web)
│   ├── src/
│   │   ├── main.rs     # entry point, CORS, wiring route
│   │   ├── config.rs   # konfigurasi dari .env
│   │   ├── models.rs   # struct User & DTO request/response
│   │   ├── auth.rs     # JWT, Argon2, extractor AuthUser
│   │   ├── handlers.rs # handler /api/health dan /api/auth/*
│   │   ├── crud.rs     # CRUD dokumen, album, foto + stats
│   │   ├── content.rs  # struct Document, Album, Photo, Stats
│   │   ├── files.rs    # whitelist ekstensi file & kategori
│   │   ├── audit.rs    # pencatatan log audit
│   │   ├── admin.rs    # manajemen user & log audit (superadmin)
│   │   └── errors.rs   # AppError -> JSON error response
│   ├── migrations/     # SQL tabel users (dijalankan otomatis saat start)
│   └── .env.example
├── frontend/           # Next.js
│   └── src/
│       ├── lib/api.ts          # instance axios + interceptor token & 401
│       ├── store/auth.ts       # zustand auth store (persist localStorage)
│       ├── components/         # AuthForm, AuthGuard
│       └── app/                # /, /login, /register, /dashboard
└── docker-compose.yml  # MySQL 8 untuk development
```

## Menjalankan

### 1. MySQL

```bash
docker compose up -d
```

Atau pakai MySQL yang sudah ada — sesuaikan `DATABASE_URL` di `backend/.env`.

### 2. Backend (port 8080)

```bash
cd backend
cp .env.example .env   # sesuaikan DATABASE_URL & JWT_SECRET
cargo run
```

Endpoint (semua endpoint konten wajib JWT dan hanya mengakses data milik user sendiri):

| Method | Endpoint                  | Keterangan                          |
| ------ | ------------------------- | ----------------------------------- |
| GET    | /api/health               | Health check (publik)               |
| POST   | /api/auth/register        | Daftar akun (publik)                |
| POST   | /api/auth/login           | Login, dapat JWT (publik)           |
| GET    | /api/auth/me              | Profil user login                   |
| GET    | /api/stats                | Jumlah dokumen, album, foto user    |
| GET    | /api/documents?search=    | Daftar dokumen (bisa dicari)        |
| POST   | /api/documents            | Unggah dokumen (multipart: file, title, description) |
| GET    | /api/documents/{id}       | Detail dokumen                      |
| PUT    | /api/documents/{id}       | Edit judul & deskripsi              |
| DELETE | /api/documents/{id}       | Hapus dokumen + file-nya            |
| GET    | /api/albums               | Daftar album (+ jumlah foto)        |
| POST   | /api/albums               | Buat album                          |
| GET    | /api/albums/{id}          | Detail album                        |
| PUT    | /api/albums/{id}          | Edit album                          |
| DELETE | /api/albums/{id}          | Hapus album + semua foto & file-nya |
| GET    | /api/albums/{id}/photos   | Foto dalam album                    |
| POST   | /api/albums/{id}/photos   | Unggah foto ke album (multipart)    |
| GET    | /api/photos?album_id=     | Galeri: semua foto (bisa filter album) |
| PUT    | /api/photos/{id}          | Ganti judul foto                    |
| DELETE | /api/photos/{id}          | Hapus foto + file-nya               |
| GET    | /api/admin/dashboard      | Data dashboard admin ArsipKu (admin & superadmin) |
| GET    | /api/admin/settings       | Konfigurasi sistem aktif (admin & superadmin) |
| GET    | /api/trash                | Daftar file di sampah (soft delete) |
| POST   | /api/trash/{kind}/{id}/restore | Pulihkan file dari sampah      |
| DELETE | /api/trash/{kind}/{id}    | Hapus permanen dari sampah          |
| GET    | /api/admin/users          | Daftar semua user + roles (superadmin) |
| POST   | /api/admin/users          | Buat user baru + roles (superadmin) |
| PUT    | /api/admin/users/{id}     | Update nama/email/roles user (superadmin) |
| PUT    | /api/admin/users/{id}/role | Ubah role user ke satu role (superadmin) |
| DELETE | /api/admin/users/{id}     | Hapus user + datanya (superadmin)   |
| GET    | /api/admin/roles          | Daftar role + jumlah user (superadmin) |
| POST   | /api/admin/roles          | Buat role baru (superadmin)         |
| PUT    | /api/admin/roles/{id}     | Update role (superadmin)            |
| DELETE | /api/admin/roles/{id}     | Hapus role kustom (superadmin)      |
| GET    | /api/audit-logs           | Log audit upload/delete (superadmin) |
| POST   | /api/uploads/init         | Mulai sesi upload chunked (validasi ekstensi & ukuran) |
| PUT    | /api/uploads/{id}/chunk/{index} | Kirim satu chunk 2 MB (berurutan, octet-stream) |
| POST   | /api/uploads/{id}/complete | Selesaikan upload: verifikasi ukuran, simpan dokumen/foto |
| DELETE | /api/uploads/{id}         | Batalkan sesi upload |

File yang diunggah tersimpan di `backend/uploads/` dan bisa diakses di
`http://localhost:8080/uploads/<nama-file>`.

Halaman frontend: `/` (landing), `/login`, `/register`, `/dashboard`
(menu card), `/documents`, `/albums`, `/albums/[id]` (isi album),
`/gallery` (semua foto), `/trash` (sampah/pulihkan file), `/admin/users` dan
`/audit-logs` (khusus superadmin).

## Dashboard Admin (ArsipKu)

Halaman `/admin` adalah dashboard admin dengan desain **ArsipKu** (Bootstrap 5,
Bootstrap Icons, palet marun) untuk role admin & superadmin: kartu KPI unggahan
terbaru dan penghapusan terakhir (klik untuk drawer detail yang bisa dicari),
shortcut menu, grafik aktivitas upload (harian/bulanan/tahunan), kapasitas
hardisk server (nyata dari filesystem), user paling banyak upload, dan distribusi
dokumen per ekstensi — semuanya dari data asli via `GET /api/admin/dashboard`.
Menu **Pengaturan** membuka `/admin/settings` (profil, kuota upload, ekstensi
yang diizinkan). Penghapusan dokumen/foto bersifat **soft delete**: file masuk
ke **Sampah** (`/trash`) dan bisa dipulihkan atau dihapus permanen.

Contoh:

```bash
curl -X POST http://localhost:8080/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Budi","email":"budi@email.com","password":"rahasia123"}'
```

### 3. Frontend (port 3000)

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

Buka http://localhost:3000 — daftar akun, login, lalu masuk ke dashboard.
