use actix_web::{web, HttpResponse};
use chrono::NaiveDateTime;
use serde::Serialize;
use sqlx::{FromRow, MySqlPool};

use crate::{
    audit::log_action,
    auth::AuthUser,
    errors::{AppError, AppResult},
};

/// Item di Sampah (dokumen/foto yang dihapus secara soft-delete).
#[derive(Debug, Clone, FromRow, Serialize)]
pub struct TrashItem {
    pub kind: String, // "document" | "photo"
    pub id: String,
    pub user_id: String,
    pub owner_name: Option<String>,
    pub title: String,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub deleted_at: Option<NaiveDateTime>,
}

const TRASH_QUERY: &str = "
    SELECT 'document' AS kind, d.id, d.user_id, u.name AS owner_name, d.title,
           d.file_name, d.file_path, d.file_size, d.deleted_at
    FROM documents d JOIN users u ON u.id = d.user_id
    WHERE d.deleted_at IS NOT NULL
    UNION ALL
    SELECT 'photo' AS kind, p.id, p.user_id, u.name AS owner_name, p.title,
           p.file_name, p.file_path, p.file_size, p.deleted_at
    FROM photos p JOIN users u ON u.id = p.user_id
    WHERE p.deleted_at IS NOT NULL
";

/// Hapus permanen item sampah yang melewati masa retensi (Pengaturan:
/// trash_retention_days, default 30 hari). Dipanggil saat daftar sampah dibuka.
async fn purge_expired(pool: &MySqlPool, auth: &AuthUser) {
    let days = crate::settings::trash_retention_days(pool).await;
    for (table, kind, action) in [
        ("documents", "document", "document.purge"),
        ("photos", "photo", "photo.purge"),
    ] {
        let rows: Vec<(String, String, String)> = sqlx::query_as(&format!(
            "SELECT id, file_name, file_path FROM {table} \
             WHERE deleted_at IS NOT NULL AND deleted_at < NOW() - INTERVAL ? DAY"
        ))
        .bind(days)
        .fetch_all(pool)
        .await
        .unwrap_or_default();
        for (id, file_name, file_path) in rows {
            let _ = std::fs::remove_file(&file_path);
            let _ = sqlx::query(&format!("DELETE FROM {table} WHERE id = ?"))
                .bind(&id)
                .execute(pool)
                .await;
            crate::audit::log_action(
                pool,
                auth,
                action,
                kind,
                Some(&id),
                &file_name,
                Some(format!("kedaluwarsa: melewati retensi sampah {days} hari")),
            )
            .await;
        }
    }
}

pub async fn list_trash(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    purge_expired(pool.as_ref(), &auth).await;
    let mut items: Vec<TrashItem> = if auth.can_view_all() {
        sqlx::query_as(&format!("{TRASH_QUERY} ORDER BY deleted_at DESC"))
            .fetch_all(pool.as_ref())
            .await?
    } else {
        // Filter kepemilikan dilakukan di Rust agar query UNION tetap sederhana.
        let all: Vec<TrashItem> = sqlx::query_as(&format!("{TRASH_QUERY} ORDER BY deleted_at DESC"))
            .fetch_all(pool.as_ref())
            .await?;
        all.into_iter().filter(|i| i.user_id == auth.id).collect()
    };
    items.sort_by(|a, b| b.deleted_at.cmp(&a.deleted_at));
    Ok(HttpResponse::Ok().json(items))
}

async fn find_trash_item(
    pool: &MySqlPool,
    kind: &str,
    id: &str,
) -> AppResult<(String, String, String, String)> {
    // (user_id, title, file_name, file_path)
    let row: Option<(String, String, String, String)> = match kind {
        "document" => {
            sqlx::query_as(
                "SELECT user_id, title, file_name, file_path FROM documents WHERE id = ? AND deleted_at IS NOT NULL",
            )
            .bind(id)
            .fetch_optional(pool)
            .await?
        }
        "photo" => {
            sqlx::query_as(
                "SELECT user_id, title, file_name, file_path FROM photos WHERE id = ? AND deleted_at IS NOT NULL",
            )
            .bind(id)
            .fetch_optional(pool)
            .await?
        }
        _ => return Err(AppError::BadRequest("Jenis item tidak dikenal".into())),
    };
    row.ok_or_else(|| AppError::NotFound("Item tidak ditemukan di sampah".into()))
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

// POST /api/trash/{kind}/{id}/restore — pulihkan dari sampah.
pub async fn restore_item(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<(String, String)>,
) -> AppResult<HttpResponse> {
    let (kind, id) = path.into_inner();
    let (owner, _title, file_name, _path) = find_trash_item(&pool, &kind, &id).await?;
    require_modify(&auth, &owner)?;

    let table = if kind == "document" { "documents" } else { "photos" };
    sqlx::query(&format!(
        "UPDATE {table} SET deleted_at = NULL WHERE id = ?"
    ))
    .bind(&id)
    .execute(pool.as_ref())
    .await?;

    let action = if kind == "document" {
        "document.restore"
    } else {
        "photo.restore"
    };
    log_action(
        &pool,
        &auth,
        action,
        &kind,
        Some(&id),
        &file_name,
        Some(format!("dipulihkan dari sampah, pemilik: {owner}")),
    )
    .await;

    Ok(HttpResponse::Ok().json(serde_json::json!({ "restored": true })))
}

// DELETE /api/trash/{kind}/{id} — hapus permanen (baris + file di disk).
pub async fn purge_item(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<(String, String)>,
) -> AppResult<HttpResponse> {
    let (kind, id) = path.into_inner();
    let (owner, _title, file_name, file_path) = find_trash_item(&pool, &kind, &id).await?;
    require_modify(&auth, &owner)?;

    let table = if kind == "document" { "documents" } else { "photos" };
    sqlx::query(&format!("DELETE FROM {table} WHERE id = ?"))
        .bind(&id)
        .execute(pool.as_ref())
        .await?;
    let _ = std::fs::remove_file(&file_path);

    let action = if kind == "document" {
        "document.purge"
    } else {
        "photo.purge"
    };
    log_action(
        &pool,
        &auth,
        action,
        &kind,
        Some(&id),
        &file_name,
        Some(format!("dihapus permanen dari sampah, pemilik: {owner}")),
    )
    .await;

    Ok(HttpResponse::NoContent().finish())
}

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/trash")
            .route("", web::get().to(list_trash))
            .route("/{kind}/{id}/restore", web::post().to(restore_item))
            .route("/{kind}/{id}", web::delete().to(purge_item)),
    );
}
