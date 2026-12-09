use actix_multipart::Multipart;
use actix_web::{web, HttpResponse};
use futures_util::TryStreamExt;
use sqlx::MySqlPool;
use std::io::Write;
use uuid::Uuid;
use validator::Validate;

use crate::{
    audit::log_action,
    auth::AuthUser,
    config::Config,
    content::{
        Album, AlbumRequest, Document, Photo, PhotoWithAlbum, Stats, UpdateDocumentRequest,
        UpdatePhotoRequest,
    },
    errors::{AppError, AppResult},
    files,
};

pub const UPLOAD_DIR: &str = "uploads";

struct UploadedFile {
    original_name: String,
    saved_path: String, // relatif, mis. "uploads/xxx.pdf"
    size: i64,
    content_type: String,
}

/// Simpan satu file dari multipart ke folder uploads/.
async fn save_upload(
    mut payload: Multipart,
) -> AppResult<(UploadedFile, std::collections::HashMap<String, String>)> {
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
            let ext = files::extension_of(&original);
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

/// Validasi file setelah tersimpan: tipe harus didukung & ukuran di bawah batas.
/// Daftar ekstensi & batas ukuran memakai nilai efektif dari Pengaturan.
/// File yang tidak lolos langsung dihapus dari disk.
async fn validate_upload(
    pool: &MySqlPool,
    file: &UploadedFile,
    config: &Config,
    kind: &str,
) -> AppResult<()> {
    let ext = files::extension_of(&file.original_name);
    let allowed_list = if kind == "image" {
        crate::settings::image_extensions(pool).await
    } else {
        crate::settings::document_extensions(pool).await
    };
    if !allowed_list.contains(&ext) {
        remove_file(&file.saved_path);
        return Err(AppError::UnsupportedFileType(format!(
            "Tipe file tidak didukung: {}",
            file.original_name
        )));
    }
    let max_mb = crate::settings::effective_max_upload_mb(pool, config).await;
    if file.size > max_mb * 1024 * 1024 {
        remove_file(&file.saved_path);
        return Err(AppError::PayloadTooLarge(format!(
            "Ukuran file melebihi batas {} MB",
            max_mb
        )));
    }
    Ok(())
}

// ================= STATS =================

pub async fn stats(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    let (documents, albums, photos) = if auth.can_view_all() {
        let d: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM documents WHERE deleted_at IS NULL")
            .fetch_one(pool.as_ref())
            .await?;
        let a: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM albums")
            .fetch_one(pool.as_ref())
            .await?;
        let p: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM photos WHERE deleted_at IS NULL")
            .fetch_one(pool.as_ref())
            .await?;
        (d, a, p)
    } else {
        let d: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM documents WHERE user_id = ? AND deleted_at IS NULL")
            .bind(&auth.id)
            .fetch_one(pool.as_ref())
            .await?;
        let a: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM albums WHERE user_id = ?")
            .bind(&auth.id)
            .fetch_one(pool.as_ref())
            .await?;
        let p: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM photos WHERE user_id = ? AND deleted_at IS NULL")
            .bind(&auth.id)
            .fetch_one(pool.as_ref())
            .await?;
        (d, a, p)
    };
    Ok(HttpResponse::Ok().json(Stats {
        documents,
        albums,
        photos,
    }))
}

// ================= DOCUMENTS =================

const DOC_SELECT: &str =
    "SELECT d.*, u.name AS owner_name, f.name AS folder_name \
     FROM documents d JOIN users u ON u.id = d.user_id \
     LEFT JOIN folders f ON f.id = d.folder_id";

pub(crate) async fn find_document(pool: &MySqlPool, id: &str, auth: &AuthUser) -> AppResult<Document> {
    let doc: Option<Document> = sqlx::query_as(&format!("{DOC_SELECT} WHERE d.id = ? AND d.deleted_at IS NULL"))
        .bind(id)
        .fetch_optional(pool)
        .await?;
    let doc = doc.ok_or_else(|| AppError::NotFound("Dokumen tidak ditemukan".into()))?;
    if doc.user_id != auth.id && !auth.can_view_all() {
        return Err(AppError::NotFound("Dokumen tidak ditemukan".into()));
    }
    Ok(doc)
}

fn require_modify(auth: &AuthUser, owner_id: &str) -> AppResult<()> {
    if auth.can_modify(owner_id) {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Kamu tidak boleh mengubah data milik user lain".into(),
        ))
    }
}

pub async fn list_documents(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> AppResult<HttpResponse> {
    let search = query.get("search").cloned().unwrap_or_default();
    let category = query.get("category").cloned().unwrap_or_default();
    // Filter folder: "" = semua, "none" = tanpa folder, selain itu id folder.
    let folder = query.get("folder").cloned().unwrap_or_default();
    let like = format!("%{search}%");
    let folder_clause = match folder.as_str() {
        "" => "",
        "none" => " AND d.folder_id IS NULL",
        _ => " AND d.folder_id = ?",
    };
    let sql_all = format!(
        "{DOC_SELECT} WHERE d.deleted_at IS NULL AND (d.title LIKE ? OR d.file_name LIKE ?) \
         AND (? = '' OR d.category = ?){folder_clause} ORDER BY d.created_at DESC"
    );
    let sql_own = format!(
        "{DOC_SELECT} WHERE d.deleted_at IS NULL AND d.user_id = ? AND (d.title LIKE ? OR d.file_name LIKE ?) \
         AND (? = '' OR d.category = ?){folder_clause} ORDER BY d.created_at DESC"
    );
    let mut docs: Vec<Document> = if auth.can_view_all() {
        let mut q = sqlx::query_as(&sql_all).bind(&like).bind(&like).bind(&category).bind(&category);
        if folder != "" && folder != "none" {
            q = q.bind(&folder);
        }
        q.fetch_all(pool.as_ref()).await?
    } else {
        let mut q = sqlx::query_as(&sql_own)
            .bind(&auth.id)
            .bind(&like)
            .bind(&like)
            .bind(&category)
            .bind(&category);
        if folder != "" && folder != "none" {
            q = q.bind(&folder);
        }
        q.fetch_all(pool.as_ref()).await?
    };
    // Dokumen di folder terbatas tidak tampil ke user yang tidak punya akses
    // (kecuali pemilik dokumen dan superadmin).
    if !auth.is_superadmin() {
        let accessible = crate::folders::list_accessible_folders(pool.as_ref(), &auth).await?;
        docs.retain(|d| match &d.folder_id {
            None => true,
            Some(fid) => d.user_id == auth.id || accessible.iter().any(|f| &f.id == fid),
        });
    }
    Ok(HttpResponse::Ok().json(docs))
}

pub async fn get_document(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let doc = find_document(&pool, &path, &auth).await?;
    Ok(HttpResponse::Ok().json(doc))
}

pub async fn create_document(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    auth: AuthUser,
    payload: Multipart,
) -> AppResult<HttpResponse> {
    let (file, fields) = save_upload(payload).await?;
    validate_upload(pool.as_ref(), &file, &config, "document").await?;

    let title = fields
        .get("title")
        .filter(|t| !t.trim().is_empty())
        .cloned()
        .unwrap_or_else(|| file.original_name.clone());
    let description = fields.get("description").cloned();
    let category = files::category_of(&file.original_name).to_string();

    // Folder tujuan opsional: harus ada, boleh diakses user, dan kuotanya cukup.
    let folder_id = fields
        .get("folder_id")
        .filter(|v| !v.trim().is_empty())
        .cloned();
    if let Some(fid) = &folder_id {
        let exists: Option<String> = sqlx::query_scalar("SELECT id FROM folders WHERE id = ?")
            .bind(fid)
            .fetch_optional(pool.as_ref())
            .await?;
        if exists.is_none() {
            let _ = std::fs::remove_file(&file.saved_path);
            return Err(AppError::BadRequest("Folder tujuan tidak ditemukan".into()));
        }
        if !crate::folders::can_access_folder(pool.as_ref(), &auth, fid).await? {
            let _ = std::fs::remove_file(&file.saved_path);
            return Err(AppError::Forbidden(
                "Kamu tidak punya akses upload ke folder ini".into(),
            ));
        }
        if let Err(e) = crate::folders::check_folder_quota(pool.as_ref(), fid, file.size).await {
            let _ = std::fs::remove_file(&file.saved_path);
            return Err(e);
        }
    }

    let id = Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO documents (id, user_id, title, description, file_name, file_path, file_type, category, file_size, folder_id) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&auth.id)
    .bind(&title)
    .bind(&description)
    .bind(&file.original_name)
    .bind(&file.saved_path)
    .bind(&file.content_type)
    .bind(&category)
    .bind(file.size)
    .bind(&folder_id)
    .execute(pool.as_ref())
    .await?;

    log_action(
        pool.as_ref(),
        &auth,
        "document.upload",
        "document",
        Some(&id),
        &file.original_name,
        Some(format!(
            "judul: {title}, kategori: {category}, ukuran: {} bytes",
            file.size
        )),
    )
    .await;

    let saved = find_document(&pool, &id, &auth).await?;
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
    let doc = find_document(&pool, &path, &auth).await?;
    require_modify(&auth, &doc.user_id)?;
    sqlx::query("UPDATE documents SET title = ?, description = ? WHERE id = ?")
        .bind(&body.title)
        .bind(&body.description)
        .bind(path.as_str())
        .execute(pool.as_ref())
        .await?;
    let doc = find_document(&pool, &path, &auth).await?;
    Ok(HttpResponse::Ok().json(doc))
}

pub async fn delete_document(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let doc = find_document(&pool, &path, &auth).await?;
    require_modify(&auth, &doc.user_id)?;
    sqlx::query("UPDATE documents SET deleted_at = NOW() WHERE id = ?")
        .bind(path.as_str())
        .execute(pool.as_ref())
        .await?;
    // Soft delete: file tetap di disk agar bisa dipulihkan dari Sampah.

    log_action(
        pool.as_ref(),
        &auth,
        "document.delete",
        "document",
        Some(&doc.id),
        &doc.file_name,
        Some(format!(
            "judul: {}, kategori: {}, ukuran: {} bytes, pemilik: {}",
            doc.title, doc.category, doc.file_size, doc.user_id
        )),
    )
    .await;

    Ok(HttpResponse::NoContent().finish())
}

// ================= ALBUMS =================

const ALBUM_SELECT: &str = "SELECT a.id, a.user_id, u.name AS owner_name, a.name, a.description, \
    (SELECT COUNT(*) FROM photos p WHERE p.album_id = a.id AND p.deleted_at IS NULL) AS photo_count, \
    a.created_at, a.updated_at FROM albums a JOIN users u ON u.id = a.user_id";

pub(crate) async fn find_album(pool: &MySqlPool, id: &str, auth: &AuthUser) -> AppResult<Album> {
    let album: Option<Album> = sqlx::query_as(&format!("{ALBUM_SELECT} WHERE a.id = ?"))
        .bind(id)
        .fetch_optional(pool)
        .await?;
    let album = album.ok_or_else(|| AppError::NotFound("Album tidak ditemukan".into()))?;
    if album.user_id != auth.id && !auth.can_view_all() {
        return Err(AppError::NotFound("Album tidak ditemukan".into()));
    }
    Ok(album)
}

pub async fn list_albums(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    let albums: Vec<Album> = if auth.can_view_all() {
        sqlx::query_as(&format!("{ALBUM_SELECT} ORDER BY a.created_at DESC"))
            .fetch_all(pool.as_ref())
            .await?
    } else {
        sqlx::query_as(&format!(
            "{ALBUM_SELECT} WHERE a.user_id = ? ORDER BY a.created_at DESC"
        ))
        .bind(&auth.id)
        .fetch_all(pool.as_ref())
        .await?
    };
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
    let album = find_album(&pool, &id, &auth).await?;
    Ok(HttpResponse::Created().json(album))
}

pub async fn get_album(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let album = find_album(&pool, &path, &auth).await?;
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
    let album = find_album(&pool, &path, &auth).await?;
    require_modify(&auth, &album.user_id)?;
    sqlx::query("UPDATE albums SET name = ?, description = ? WHERE id = ?")
        .bind(&body.name)
        .bind(&body.description)
        .bind(path.as_str())
        .execute(pool.as_ref())
        .await?;
    let album = find_album(&pool, &path, &auth).await?;
    Ok(HttpResponse::Ok().json(album))
}

pub async fn delete_album(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let album = find_album(&pool, &path, &auth).await?;
    require_modify(&auth, &album.user_id)?;
    // Kumpulkan file foto dulu untuk dihapus dari disk setelah baris terhapus (FK cascade).
    let files: Vec<(String,)> =
        sqlx::query_as("SELECT file_path FROM photos WHERE album_id = ?")
            .bind(path.as_str())
            .fetch_all(pool.as_ref())
            .await?;
    let photo_count = files.len();
    sqlx::query("DELETE FROM albums WHERE id = ?")
        .bind(path.as_str())
        .execute(pool.as_ref())
        .await?;
    for (p,) in files {
        remove_file(&p);
    }

    log_action(
        pool.as_ref(),
        &auth,
        "album.delete",
        "album",
        Some(&album.id),
        &album.name,
        Some(format!(
            "{photo_count} foto ikut terhapus, pemilik: {}",
            album.user_id
        )),
    )
    .await;

    Ok(HttpResponse::NoContent().finish())
}

// ================= PHOTOS / GALLERY =================

const PHOTO_SELECT: &str =
    "SELECT p.*, u.name AS owner_name FROM photos p JOIN users u ON u.id = p.user_id";

pub async fn list_photos(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let _ = find_album(&pool, &path, &auth).await?;
    let photos: Vec<Photo> = sqlx::query_as(&format!(
        "{PHOTO_SELECT} WHERE p.album_id = ? AND p.deleted_at IS NULL ORDER BY p.created_at DESC"
    ))
    .bind(path.as_str())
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
    let base = "SELECT p.*, a.name AS album_name, u.name AS owner_name \
                FROM photos p JOIN albums a ON a.id = p.album_id JOIN users u ON u.id = p.user_id";
    let photos: Vec<PhotoWithAlbum> = match (auth.can_view_all(), album_id.is_empty()) {
        (true, true) => {
            sqlx::query_as(&format!("{base} WHERE p.deleted_at IS NULL ORDER BY p.created_at DESC"))
                .fetch_all(pool.as_ref())
                .await?
        }
        (true, false) => {
            sqlx::query_as(&format!(
                "{base} WHERE p.deleted_at IS NULL AND p.album_id = ? ORDER BY p.created_at DESC"
            ))
            .bind(&album_id)
            .fetch_all(pool.as_ref())
            .await?
        }
        (false, true) => {
            sqlx::query_as(&format!(
                "{base} WHERE p.deleted_at IS NULL AND p.user_id = ? ORDER BY p.created_at DESC"
            ))
            .bind(&auth.id)
            .fetch_all(pool.as_ref())
            .await?
        }
        (false, false) => {
            sqlx::query_as(&format!(
                "{base} WHERE p.deleted_at IS NULL AND p.user_id = ? AND p.album_id = ? ORDER BY p.created_at DESC"
            ))
            .bind(&auth.id)
            .bind(&album_id)
            .fetch_all(pool.as_ref())
            .await?
        }
    };
    Ok(HttpResponse::Ok().json(photos))
}

pub async fn create_photo(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    auth: AuthUser,
    path: web::Path<String>,
    payload: Multipart,
) -> AppResult<HttpResponse> {
    let album = find_album(&pool, &path, &auth).await?;
    require_modify(&auth, &album.user_id)?;
    let (file, fields) = save_upload(payload).await?;
    validate_upload(pool.as_ref(), &file, &config, "image").await?;
    let title = fields
        .get("title")
        .cloned()
        .unwrap_or_else(|| file.original_name.clone());

    let id = Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO photos (id, album_id, user_id, title, file_name, file_path, file_size) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&album.id)
    .bind(&auth.id)
    .bind(&title)
    .bind(&file.original_name)
    .bind(&file.saved_path)
    .bind(file.size)
    .execute(pool.as_ref())
    .await?;

    log_action(
        pool.as_ref(),
        &auth,
        "photo.upload",
        "photo",
        Some(&id),
        &file.original_name,
        Some(format!(
            "album: {}, ukuran: {} bytes",
            album.name, file.size
        )),
    )
    .await;

    let photo = find_photo(&pool, &id, &auth).await?;
    Ok(HttpResponse::Created().json(photo))
}

pub(crate) async fn find_photo(pool: &MySqlPool, id: &str, auth: &AuthUser) -> AppResult<Photo> {
    let photo: Option<Photo> = sqlx::query_as(&format!("{PHOTO_SELECT} WHERE p.id = ? AND p.deleted_at IS NULL"))
        .bind(id)
        .fetch_optional(pool)
        .await?;
    let photo = photo.ok_or_else(|| AppError::NotFound("Foto tidak ditemukan".into()))?;
    if photo.user_id != auth.id && !auth.can_view_all() {
        return Err(AppError::NotFound("Foto tidak ditemukan".into()));
    }
    Ok(photo)
}

pub async fn update_photo(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<UpdatePhotoRequest>,
) -> AppResult<HttpResponse> {
    let photo = find_photo(&pool, &path, &auth).await?;
    require_modify(&auth, &photo.user_id)?;
    sqlx::query("UPDATE photos SET title = ? WHERE id = ?")
        .bind(&body.title)
        .bind(path.as_str())
        .execute(pool.as_ref())
        .await?;
    let photo = find_photo(&pool, &path, &auth).await?;
    Ok(HttpResponse::Ok().json(photo))
}

pub async fn delete_photo(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let photo = find_photo(&pool, &path, &auth).await?;
    require_modify(&auth, &photo.user_id)?;
    sqlx::query("UPDATE photos SET deleted_at = NOW() WHERE id = ?")
        .bind(path.as_str())
        .execute(pool.as_ref())
        .await?;
    // Soft delete: file tetap di disk agar bisa dipulihkan dari Sampah.

    log_action(
        pool.as_ref(),
        &auth,
        "photo.delete",
        "photo",
        Some(&photo.id),
        &photo.file_name,
        Some(format!(
            "album: {}, ukuran: {} bytes, pemilik: {}",
            photo.album_id, photo.file_size, photo.user_id
        )),
    )
    .await;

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
