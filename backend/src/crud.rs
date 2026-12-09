use actix_multipart::Multipart;
use actix_web::{web, HttpResponse};
use futures_util::TryStreamExt;
use sqlx::MySqlPool;
use std::io::Write;
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::AuthUser,
    content::{
        Album, AlbumRequest, Document, Photo, PhotoWithAlbum, Stats, UpdateDocumentRequest,
        UpdatePhotoRequest,
    },
    errors::{AppError, AppResult},
};

pub const UPLOAD_DIR: &str = "uploads";

struct UploadedFile {
    original_name: String,
    saved_path: String, // relatif, mis. "uploads/xxx.pdf"
    size: i64,
    content_type: String,
}

/// Simpan satu file dari multipart ke folder uploads/.
async fn save_upload(mut payload: Multipart) -> AppResult<(UploadedFile, std::collections::HashMap<String, String>)> {
    let mut fields = std::collections::HashMap::new();
    let mut saved: Option<UploadedFile> = None;

    while let Some(mut field) = payload
        .try_next()
        .await
        .map_err(|e| AppError::BadRequest(format!("Upload tidak valid: {e}")))?
    {
        let disposition = field.content_disposition().cloned();
        let name = disposition
            .as_ref()
            .and_then(|d| d.get_name())
            .unwrap_or("")
            .to_string();

        if name == "file" {
            let original = disposition
                .as_ref()
                .and_then(|d| d.get_filename())
                .unwrap_or("file")
                .to_string();
            let ext = std::path::Path::new(&original)
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();
            let stored = if ext.is_empty() {
                Uuid::new_v4().to_string()
            } else {
                format!("{}.{}", Uuid::new_v4(), ext)
            };
            let disk_path = format!("{UPLOAD_DIR}/{stored}");
            let content_type = field
                .content_type()
                .map(|m| m.to_string())
                .unwrap_or_default();

            let mut f = std::fs::File::create(&disk_path)
                .map_err(|e| AppError::Internal(e.to_string()))?;
            let mut size: i64 = 0;
            while let Some(chunk) = field
                .try_next()
                .await
                .map_err(|e| AppError::BadRequest(format!("Upload gagal: {e}")))?
            {
                size += chunk.len() as i64;
                f.write_all(&chunk)
                    .map_err(|e| AppError::Internal(e.to_string()))?;
            }
            saved = Some(UploadedFile {
                original_name: original,
                saved_path: disk_path,
                size,
                content_type,
            });
        } else {
            let mut value = Vec::new();
            while let Some(chunk) = field
                .try_next()
                .await
                .map_err(|e| AppError::BadRequest(format!("Upload gagal: {e}")))?
            {
                value.extend_from_slice(&chunk);
            }
            fields.insert(name, String::from_utf8_lossy(&value).to_string());
        }
    }

    let file = saved.ok_or_else(|| AppError::BadRequest("File wajib diunggah".into()))?;
    Ok((file, fields))
}

fn remove_file(path: &str) {
    let _ = std::fs::remove_file(path);
}

// ================= STATS =================

pub async fn stats(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    let documents: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM documents WHERE user_id = ?")
        .bind(&auth.id)
        .fetch_one(pool.as_ref())
        .await?;
    let albums: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM albums WHERE user_id = ?")
        .bind(&auth.id)
        .fetch_one(pool.as_ref())
        .await?;
    let photos: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM photos WHERE user_id = ?")
        .bind(&auth.id)
        .fetch_one(pool.as_ref())
        .await?;
    Ok(HttpResponse::Ok().json(Stats {
        documents,
        albums,
        photos,
    }))
}

// ================= DOCUMENTS =================

pub async fn list_documents(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> AppResult<HttpResponse> {
    let search = query.get("search").cloned().unwrap_or_default();
    let like = format!("%{search}%");
    let docs: Vec<Document> = sqlx::query_as(
        "SELECT * FROM documents WHERE user_id = ? AND (title LIKE ? OR file_name LIKE ?) ORDER BY created_at DESC",
    )
    .bind(&auth.id)
    .bind(&like)
    .bind(&like)
    .fetch_all(pool.as_ref())
    .await?;
    Ok(HttpResponse::Ok().json(docs))
}

async fn find_document(pool: &MySqlPool, id: &str, user_id: &str) -> AppResult<Document> {
    sqlx::query_as("SELECT * FROM documents WHERE id = ? AND user_id = ?")
        .bind(id)
        .bind(user_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound("Dokumen tidak ditemukan".into()))
}

pub async fn get_document(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let doc = find_document(&pool, &path, &auth.id).await?;
    Ok(HttpResponse::Ok().json(doc))
}

pub async fn create_document(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    payload: Multipart,
) -> AppResult<HttpResponse> {
    let (file, fields) = save_upload(payload).await?;
    let title = fields
        .get("title")
        .filter(|t| !t.trim().is_empty())
        .cloned()
        .unwrap_or_else(|| file.original_name.clone());
    let description = fields.get("description").cloned();

    let doc = Document {
        id: Uuid::new_v4().to_string(),
        user_id: auth.id.clone(),
        title,
        description,
        file_name: file.original_name.clone(),
        file_path: file.saved_path.clone(),
        file_type: file.content_type.clone(),
        file_size: file.size,
        created_at: chrono::Utc::now().naive_utc(),
        updated_at: chrono::Utc::now().naive_utc(),
    };

    sqlx::query(
        "INSERT INTO documents (id, user_id, title, description, file_name, file_path, file_type, file_size) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&doc.id)
    .bind(&doc.user_id)
    .bind(&doc.title)
    .bind(&doc.description)
    .bind(&doc.file_name)
    .bind(&doc.file_path)
    .bind(&doc.file_type)
    .bind(doc.file_size)
    .execute(pool.as_ref())
    .await?;

    let saved = find_document(&pool, &doc.id, &auth.id).await?;
    Ok(HttpResponse::Created().json(saved))
}

pub async fn update_document(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<UpdateDocumentRequest>,
) -> AppResult<HttpResponse> {
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let _ = find_document(&pool, &path, &auth.id).await?;
    sqlx::query("UPDATE documents SET title = ?, description = ? WHERE id = ? AND user_id = ?")
        .bind(&body.title)
        .bind(&body.description)
        .bind(path.as_str())
        .bind(&auth.id)
        .execute(pool.as_ref())
        .await?;
    let doc = find_document(&pool, &path, &auth.id).await?;
    Ok(HttpResponse::Ok().json(doc))
}

pub async fn delete_document(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let doc = find_document(&pool, &path, &auth.id).await?;
    sqlx::query("DELETE FROM documents WHERE id = ? AND user_id = ?")
        .bind(path.as_str())
        .bind(&auth.id)
        .execute(pool.as_ref())
        .await?;
    remove_file(&doc.file_path);
    Ok(HttpResponse::NoContent().finish())
}

// ================= ALBUMS =================

const ALBUM_SELECT: &str = "SELECT a.id, a.user_id, a.name, a.description, \
    (SELECT COUNT(*) FROM photos p WHERE p.album_id = a.id) AS photo_count, \
    a.created_at, a.updated_at FROM albums a";

async fn find_album(pool: &MySqlPool, id: &str, user_id: &str) -> AppResult<Album> {
    sqlx::query_as(&format!(
        "{ALBUM_SELECT} WHERE a.id = ? AND a.user_id = ?"
    ))
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Album tidak ditemukan".into()))
}

pub async fn list_albums(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    let albums: Vec<Album> = sqlx::query_as(&format!(
        "{ALBUM_SELECT} WHERE a.user_id = ? ORDER BY a.created_at DESC"
    ))
    .bind(&auth.id)
    .fetch_all(pool.as_ref())
    .await?;
    Ok(HttpResponse::Ok().json(albums))
}

pub async fn create_album(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<AlbumRequest>,
) -> AppResult<HttpResponse> {
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let id = Uuid::new_v4().to_string();
    sqlx::query("INSERT INTO albums (id, user_id, name, description) VALUES (?, ?, ?, ?)")
        .bind(&id)
        .bind(&auth.id)
        .bind(&body.name)
        .bind(&body.description)
        .execute(pool.as_ref())
        .await?;
    let album = find_album(&pool, &id, &auth.id).await?;
    Ok(HttpResponse::Created().json(album))
}

pub async fn get_album(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let album = find_album(&pool, &path, &auth.id).await?;
    Ok(HttpResponse::Ok().json(album))
}

pub async fn update_album(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<AlbumRequest>,
) -> AppResult<HttpResponse> {
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let _ = find_album(&pool, &path, &auth.id).await?;
    sqlx::query("UPDATE albums SET name = ?, description = ? WHERE id = ? AND user_id = ?")
        .bind(&body.name)
        .bind(&body.description)
        .bind(path.as_str())
        .bind(&auth.id)
        .execute(pool.as_ref())
        .await?;
    let album = find_album(&pool, &path, &auth.id).await?;
    Ok(HttpResponse::Ok().json(album))
}

pub async fn delete_album(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let _ = find_album(&pool, &path, &auth.id).await?;
    // Kumpulkan file foto dulu untuk dihapus dari disk setelah baris terhapus (FK cascade).
    let files: Vec<(String,)> =
        sqlx::query_as("SELECT file_path FROM photos WHERE album_id = ? AND user_id = ?")
            .bind(path.as_str())
            .bind(&auth.id)
            .fetch_all(pool.as_ref())
            .await?;
    sqlx::query("DELETE FROM albums WHERE id = ? AND user_id = ?")
        .bind(path.as_str())
        .bind(&auth.id)
        .execute(pool.as_ref())
        .await?;
    for (p,) in files {
        remove_file(&p);
    }
    Ok(HttpResponse::NoContent().finish())
}

// ================= PHOTOS / GALLERY =================

pub async fn list_photos(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let _ = find_album(&pool, &path, &auth.id).await?;
    let photos: Vec<Photo> = sqlx::query_as(
        "SELECT * FROM photos WHERE album_id = ? AND user_id = ? ORDER BY created_at DESC",
    )
    .bind(path.as_str())
    .bind(&auth.id)
    .fetch_all(pool.as_ref())
    .await?;
    Ok(HttpResponse::Ok().json(photos))
}

pub async fn list_all_photos(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> AppResult<HttpResponse> {
    let album_id = query.get("album_id").cloned().unwrap_or_default();
    let photos: Vec<PhotoWithAlbum> = if album_id.is_empty() {
        sqlx::query_as(
            "SELECT p.*, a.name AS album_name FROM photos p JOIN albums a ON a.id = p.album_id \
             WHERE p.user_id = ? ORDER BY p.created_at DESC",
        )
        .bind(&auth.id)
        .fetch_all(pool.as_ref())
        .await?
    } else {
        sqlx::query_as(
            "SELECT p.*, a.name AS album_name FROM photos p JOIN albums a ON a.id = p.album_id \
             WHERE p.user_id = ? AND p.album_id = ? ORDER BY p.created_at DESC",
        )
        .bind(&auth.id)
        .bind(&album_id)
        .fetch_all(pool.as_ref())
        .await?
    };
    Ok(HttpResponse::Ok().json(photos))
}

pub async fn create_photo(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    payload: Multipart,
) -> AppResult<HttpResponse> {
    let album = find_album(&pool, &path, &auth.id).await?;
    let (file, fields) = save_upload(payload).await?;
    let title = fields
        .get("title")
        .cloned()
        .unwrap_or_else(|| file.original_name.clone());

    let photo = Photo {
        id: Uuid::new_v4().to_string(),
        album_id: album.id.clone(),
        user_id: auth.id.clone(),
        title,
        file_name: file.original_name.clone(),
        file_path: file.saved_path.clone(),
        file_size: file.size,
        created_at: chrono::Utc::now().naive_utc(),
        updated_at: chrono::Utc::now().naive_utc(),
    };

    sqlx::query(
        "INSERT INTO photos (id, album_id, user_id, title, file_name, file_path, file_size) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&photo.id)
    .bind(&photo.album_id)
    .bind(&photo.user_id)
    .bind(&photo.title)
    .bind(&photo.file_name)
    .bind(&photo.file_path)
    .bind(photo.file_size)
    .execute(pool.as_ref())
    .await?;

    Ok(HttpResponse::Created().json(photo))
}

async fn find_photo(pool: &MySqlPool, id: &str, user_id: &str) -> AppResult<Photo> {
    sqlx::query_as("SELECT * FROM photos WHERE id = ? AND user_id = ?")
        .bind(id)
        .bind(user_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound("Foto tidak ditemukan".into()))
}

pub async fn update_photo(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<UpdatePhotoRequest>,
) -> AppResult<HttpResponse> {
    let _ = find_photo(&pool, &path, &auth.id).await?;
    sqlx::query("UPDATE photos SET title = ? WHERE id = ? AND user_id = ?")
        .bind(&body.title)
        .bind(path.as_str())
        .bind(&auth.id)
        .execute(pool.as_ref())
        .await?;
    let photo = find_photo(&pool, &path, &auth.id).await?;
    Ok(HttpResponse::Ok().json(photo))
}

pub async fn delete_photo(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let photo = find_photo(&pool, &path, &auth.id).await?;
    sqlx::query("DELETE FROM photos WHERE id = ? AND user_id = ?")
        .bind(path.as_str())
        .bind(&auth.id)
        .execute(pool.as_ref())
        .await?;
    remove_file(&photo.file_path);
    Ok(HttpResponse::NoContent().finish())
}

// ================= ROUTES =================

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/stats", web::get().to(stats))
        .service(
            web::scope("/documents")
                .route("", web::get().to(list_documents))
                .route("", web::post().to(create_document))
                .route("/{id}", web::get().to(get_document))
                .route("/{id}", web::put().to(update_document))
                .route("/{id}", web::delete().to(delete_document)),
        )
        .service(
            web::scope("/albums")
                .route("", web::get().to(list_albums))
                .route("", web::post().to(create_album))
                .route("/{id}", web::get().to(get_album))
                .route("/{id}", web::put().to(update_album))
                .route("/{id}", web::delete().to(delete_album))
                .route("/{id}/photos", web::get().to(list_photos))
                .route("/{id}/photos", web::post().to(create_photo)),
        )
        .service(
            web::scope("/photos")
                .route("", web::get().to(list_all_photos))
                .route("/{id}", web::put().to(update_photo))
                .route("/{id}", web::delete().to(delete_photo)),
        );
}
