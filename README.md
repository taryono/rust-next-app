# DocManager — Manajemen Dokumen, Album & Galeri

Aplikasi manajemen dokumen, album, dan galeri per user:

- **Backend** — Rust, Actix Web, MySQL (sqlx), autentikasi JWT + hashing password Argon2, upload file (multipart) disajikan dari `/uploads`
- **Frontend** — Next.js (App Router, TypeScript) dengan **Bootstrap 5** + Bootstrap Icons, axios, zustand (auth store persisten)

Setiap user hanya bisa mengakses dokumen, album, dan fotonya sendiri.
Dashboard setelah login menampilkan menu berupa card (Dokumen, Album, Galeri)
lengkap dengan jumlah isi masing-masing dari endpoint `/api/stats`.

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

File yang diunggah tersimpan di `backend/uploads/` dan bisa diakses di
`http://localhost:8080/uploads/<nama-file>`.

Halaman frontend: `/` (landing), `/login`, `/register`, `/dashboard`
(menu card), `/documents`, `/albums`, `/albums/[id]` (isi album),
`/gallery` (semua foto).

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
