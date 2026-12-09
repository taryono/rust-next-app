use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, MySqlPool};
use std::io::{Seek, SeekFrom, Write};
use uuid::Uuid;

use crate::{
    audit::log_action,
    auth::AuthUser,
    config::Config,
    crud::{find_album, find_document, find_photo, UPLOAD_DIR},
    errors::{AppError, AppResult},
    files,
};

/// Ukuran satu potongan (chunk) upload: 2 MB.
pub const CHUNK_SIZE: i64 = 2 * 1024 * 1024;
const TMP_DIR: &str = "uploads/.tmp";

#[derive(Debug, Clone, FromRow)]
struct UploadSession {
    id: String,
    user_id: String,
    kind: String,
    album_id: Option<String>,
    folder_id: Option<String>,
    file_name: String,
    file_size: i64,
    title: Option<String>,
    description: Option<String>,
    chunks_received: i32,
    received_bytes: i64,
    temp_path: String,
}

#[derive(Debug, Deserialize)]
pub struct InitRequest {
    pub kind: String, // "document" | "photo"
    pub album_id: Option<String>,
    pub folder_id: Option<String>,
    pub file_name: String,
    pub file_size: i64,
    pub title: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct InitResponse {
    pub upload_id: String,
    pub chunk_size: i64,
    pub total_chunks: i64,
}

#[derive(Debug, Serialize)]
pub struct ChunkResponse {
    pub received_chunks: i32,
    pub received_bytes: i64,
    pub total_chunks: i64,
}

fn content_type_of(file_name: &str) -> String {
    let ct = match files::extension_of(file_name).as_str() {
        "pdf" => "application/pdf",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "tif" | "tiff" => "image/tiff",
        "bmp" => "image/bmp",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "mp4" => "video/mp4",
        "mov" => "video/quicktime",
        "avi" => "video/x-msvideo",
        "zip" => "application/zip",
        "json" => "application/json",
        "xml" => "application/xml",
        "html" => "text/html",
        "txt" | "md" | "csv" => "text/plain",
        _ => "application/octet-stream",
    };
    ct.to_string()
}

fn total_chunks(file_size: i64) -> i64 {
    if file_size <= 0 {
        0
    } else {
        (file_size + CHUNK_SIZE - 1) / CHUNK_SIZE
    }
}

async fn get_session(pool: &MySqlPool, id: &str, auth: &AuthUser) -> AppResult<UploadSession> {
    let session: Option<UploadSession> =
        sqlx::query_as("SELECT * FROM upload_sessions WHERE id = ? AND user_id = ?")
            .bind(id)
            .bind(&auth.id)
            .fetch_optional(pool)
            .await?;
    session.ok_or_else(|| AppError::NotFound("Sesi upload tidak ditemukan".into()))
}

/// Hapus sesi yang ditinggalkan > 24 jam beserta file sementaranya (best effort).
async fn cleanup_stale(pool: &MySqlPool) {
    let stale: Vec<(String, String)> = sqlx::query_as(
        "SELECT id, temp_path FROM upload_sessions WHERE created_at < NOW() - INTERVAL 24 HOUR",
    )
    .fetch_all(pool)
    .await
    .unwrap_or_default();
    for (id, temp_path) in stale {
        let _ = std::fs::remove_file(&temp_path);
        let _ = sqlx::query("DELETE FROM upload_sessions WHERE id = ?")
            .bind(id)
            .execute(pool)
            .await;
    }
}

// POST /api/uploads/init — validasi ekstensi & kapasitas, buat sesi upload.
pub async fn init_upload(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    auth: AuthUser,
    body: web::Json<InitRequest>,
) -> AppResult<HttpResponse> {
    cleanup_stale(&pool).await;

    let kind = body.kind.as_str();
    if kind != "document" && kind != "photo" {
        return Err(AppError::BadRequest(
            "kind harus 'document' atau 'photo'".into(),
        ));
    }

    // 1) Pengecekan ekstensi yang diizinkan (daftar efektif dari Pengaturan)
    let ext = files::extension_of(&body.file_name);
    let allowed_list = if kind == "photo" {
        crate::settings::image_extensions(pool.as_ref()).await
    } else {
        crate::settings::document_extensions(pool.as_ref()).await
    };
    if !allowed_list.contains(&ext) {
        return Err(AppError::UnsupportedFileType(format!(
            "Ekstensi file '{}' tidak diizinkan. Yang diizinkan: {}",
            body.file_name,
            allowed_list.join(", ")
        )));
    }

    // 2) Pengecekan kapasitas maksimal (batas efektif dari Pengaturan)
    let max_mb = crate::settings::effective_max_upload_mb(pool.as_ref(), &config).await;
    let max_bytes = max_mb * 1024 * 1024;
    if body.file_size <= 0 {
        return Err(AppError::BadRequest("Ukuran file tidak valid".into()));
    }
    if body.file_size > max_bytes {
        return Err(AppError::PayloadTooLarge(format!(
            "Ukuran file {} MB melebihi batas maksimal {} MB",
            body.file_size / (1024 * 1024),
            max_mb
        )));
    }

    // Untuk foto: album harus ada & boleh ditambah foto oleh user ini.
    if kind == "photo" {
        let album_id = body
            .album_id
            .as_deref()
            .ok_or_else(|| AppError::BadRequest("album_id wajib untuk foto".into()))?;
        let album = find_album(&pool, album_id, &auth).await?;
        if album.user_id != auth.id && !auth.is_superadmin() {
            return Err(AppError::Forbidden(
                "Tidak boleh menambah foto ke album user lain".into(),
            ));
        }
    }

    // Untuk dokumen: folder tujuan opsional — harus ada, boleh diakses, kuota cukup.
    let folder_id = if kind == "document" {
        match body.folder_id.as_deref().filter(|v| !v.trim().is_empty()) {
            Some(fid) => {
                let exists: Option<String> =
                    sqlx::query_scalar("SELECT id FROM folders WHERE id = ?")
                        .bind(fid)
                        .fetch_optional(pool.as_ref())
                        .await?;
                if exists.is_none() {
                    return Err(AppError::BadRequest("Folder tujuan tidak ditemukan".into()));
                }
                if !crate::folders::can_access_folder(pool.as_ref(), &auth, fid).await? {
                    return Err(AppError::Forbidden(
                        "Kamu tidak punya akses upload ke folder ini".into(),
                    ));
                }
                crate::folders::check_folder_quota(pool.as_ref(), fid, body.file_size).await?;
                Some(fid.to_string())
            }
            None => None,
        }
    } else {
        None
    };

    let id = Uuid::new_v4().to_string();
    std::fs::create_dir_all(TMP_DIR).map_err(|e| AppError::Internal(e.to_string()))?;
    let temp_path = format!("{TMP_DIR}/{id}.part");
    std::fs::File::create(&temp_path).map_err(|e| AppError::Internal(e.to_string()))?;

    sqlx::query(
        "INSERT INTO upload_sessions (id, user_id, kind, album_id, folder_id, file_name, file_size, title, description, temp_path) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&auth.id)
    .bind(kind)
    .bind(&body.album_id)
    .bind(&folder_id)
    .bind(&body.file_name)
    .bind(body.file_size)
    .bind(&body.title)
    .bind(&body.description)
    .bind(&temp_path)
    .execute(pool.as_ref())
    .await?;

    Ok(HttpResponse::Created().json(InitResponse {
        upload_id: id,
        chunk_size: CHUNK_SIZE,
        total_chunks: total_chunks(body.file_size),
    }))
}

// PUT /api/uploads/{id}/chunk/{index} — terima satu chunk (body mentah octet-stream).
// Chunk harus dikirim berurutan agar file tidak korup.
pub async fn upload_chunk(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<(String, i64)>,
    body: web::Bytes,
) -> AppResult<HttpResponse> {
    let (id, index) = path.into_inner();
    let session = get_session(&pool, &id, &auth).await?;

    let expected_size = if index == total_chunks(session.file_size) - 1 {
        session.file_size - index * CHUNK_SIZE
    } else {
        CHUNK_SIZE
    };
    if index != session.chunks_received as i64 {
        return Err(AppError::BadRequest(format!(
            "Chunk tidak berurutan: diharapkan index {}, diterima {index}",
            session.chunks_received
        )));
    }
    if body.len() as i64 != expected_size {
        return Err(AppError::BadRequest(format!(
            "Ukuran chunk salah: diharapkan {expected_size} byte, diterima {} byte",
            body.len()
        )));
    }

    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .open(&session.temp_path)
        .map_err(|e| AppError::Internal(e.to_string()))?;
    f.seek(SeekFrom::Start((index * CHUNK_SIZE) as u64))
        .map_err(|e| AppError::Internal(e.to_string()))?;
    f.write_all(&body)
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let received = session.received_bytes + body.len() as i64;
    sqlx::query("UPDATE upload_sessions SET chunks_received = chunks_received + 1, received_bytes = ? WHERE id = ?")
        .bind(received)
        .bind(&id)
        .execute(pool.as_ref())
        .await?;

    Ok(HttpResponse::Ok().json(ChunkResponse {
        received_chunks: session.chunks_received + 1,
        received_bytes: received,
        total_chunks: total_chunks(session.file_size),
    }))
}

// POST /api/uploads/{id}/complete — verifikasi ukuran, pindahkan file, buat record.
pub async fn complete_upload(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let id = path.into_inner();
    let session = get_session(&pool, &id, &auth).await?;

    if session.received_bytes != session.file_size {
        return Err(AppError::BadRequest(format!(
            "Upload belum lengkap: {} dari {} byte diterima",
            session.received_bytes, session.file_size
        )));
    }
    let disk_size = std::fs::metadata(&session.temp_path)
        .map(|m| m.len() as i64)
        .unwrap_or(-1);
    if disk_size != session.file_size {
        return Err(AppError::Internal(
            "Ukuran file sementara tidak cocok dengan deklarasi".into(),
        ));
    }

    // Pindahkan ke folder uploads final.
    let ext = files::extension_of(&session.file_name);
    let stored = if ext.is_empty() {
        Uuid::new_v4().to_string()
    } else {
        format!("{}.{}", Uuid::new_v4(), ext)
    };
    let final_path = format!("{UPLOAD_DIR}/{stored}");
    std::fs::rename(&session.temp_path, &final_path)
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let new_id = Uuid::new_v4().to_string();
    let response = if session.kind == "photo" {
        let album_id = session.album_id.clone().unwrap_or_default();
        let album = find_album(&pool, &album_id, &auth).await?;
        let title = session
            .title
            .clone()
            .unwrap_or_else(|| session.file_name.clone());
        sqlx::query(
            "INSERT INTO photos (id, album_id, user_id, title, file_name, file_path, file_size) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&new_id)
        .bind(&album.id)
        .bind(&auth.id)
        .bind(&title)
        .bind(&session.file_name)
        .bind(&final_path)
        .bind(session.file_size)
        .execute(pool.as_ref())
        .await?;
        log_action(
            &pool,
            &auth,
            "photo.upload",
            "photo",
            Some(&new_id),
            &session.file_name,
            Some(format!(
                "album: {}, ukuran: {} bytes (chunked)",
                album.name, session.file_size
            )),
        )
        .await;
        let photo = find_photo(&pool, &new_id, &auth).await?;
        HttpResponse::Created().json(photo)
    } else {
        let title = session
            .title
            .clone()
            .filter(|t| !t.trim().is_empty())
            .unwrap_or_else(|| session.file_name.clone());
        let category = files::category_of(&session.file_name).to_string();
        let content_type = content_type_of(&session.file_name);
        sqlx::query(
            "INSERT INTO documents (id, user_id, title, description, file_name, file_path, file_type, category, file_size, folder_id) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&new_id)
        .bind(&auth.id)
        .bind(&title)
        .bind(&session.description)
        .bind(&session.file_name)
        .bind(&final_path)
        .bind(&content_type)
        .bind(&category)
        .bind(session.file_size)
        .bind(&session.folder_id)
        .execute(pool.as_ref())
        .await?;
        log_action(
            &pool,
            &auth,
            "document.upload",
            "document",
            Some(&new_id),
            &session.file_name,
            Some(format!(
                "judul: {title}, kategori: {category}, ukuran: {} bytes (chunked)",
                session.file_size
            )),
        )
        .await;
        let doc = find_document(&pool, &new_id, &auth).await?;
        HttpResponse::Created().json(doc)
    };

    sqlx::query("DELETE FROM upload_sessions WHERE id = ?")
        .bind(&id)
        .execute(pool.as_ref())
        .await?;

    Ok(response)
}

// DELETE /api/uploads/{id} — batalkan upload, bersihkan file sementara & sesi.
pub async fn cancel_upload(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let session = get_session(&pool, &path, &auth).await?;
    let _ = std::fs::remove_file(&session.temp_path);
    sqlx::query("DELETE FROM upload_sessions WHERE id = ?")
        .bind(&session.id)
        .execute(pool.as_ref())
        .await?;
    Ok(HttpResponse::NoContent().finish())
}

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/uploads")
            // Batas payload untuk chunk: sedikit di atas ukuran chunk.
            .app_data(web::PayloadConfig::new((CHUNK_SIZE + 1024 * 1024) as usize))
            .route("/init", web::post().to(init_upload))
            .route("/{id}/chunk/{index}", web::put().to(upload_chunk))
            .route("/{id}/complete", web::post().to(complete_upload))
            .route("/{id}", web::delete().to(cancel_upload)),
    );
}
