//! Folder/direktori dokumen: hierarki folder, kuota, dan izin akses per role.
//!
//! Aturan akses:
//! - superadmin: semua folder + CRUD folder.
//! - Role lain: folder yang tidak dibatasi role (tanpa baris folder_roles)
//!   terbuka untuk semua user login; folder terbatas hanya untuk user yang
//!   memegang salah satu role yang diizinkan (pivot folder_roles vs user_roles).

use actix_web::{web, HttpResponse};
use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, MySqlPool};
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::AuthUser,
    content::Document,
    errors::{AppError, AppResult},
    models::RoleResponse,
};

#[derive(Debug, Clone, FromRow)]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub owner_id: String,
    pub quota_gb: Option<i64>,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
}

#[derive(Debug, Serialize)]
pub struct FolderResponse {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub path: String,
    pub quota_gb: Option<i64>,
    pub file_count: i64,
    pub total_bytes: i64,
    pub roles: Vec<RoleResponse>,
    pub created_at: NaiveDateTime,
}

fn require_superadmin(auth: &AuthUser) -> AppResult<()> {
    if auth.is_superadmin() {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Hanya superadmin yang boleh mengelola folder".into(),
        ))
    }
}

/// Apakah user boleh mengakses folder ini (isi & upload)?
pub async fn can_access_folder(pool: &MySqlPool, auth: &AuthUser, folder_id: &str) -> AppResult<bool> {
    if auth.is_superadmin() {
        return Ok(true);
    }
    let restricted: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM folder_roles WHERE folder_id = ?")
            .bind(folder_id)
            .fetch_one(pool)
            .await?;
    if restricted == 0 {
        return Ok(true);
    }
    let allowed: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM folder_roles fr \
         JOIN user_roles ur ON ur.role_id = fr.role_id \
         WHERE fr.folder_id = ? AND ur.user_id = ?",
    )
    .bind(folder_id)
    .bind(&auth.id)
    .fetch_one(pool)
    .await?;
    Ok(allowed > 0)
}

/// Semua folder yang boleh diakses user ini.
pub async fn list_accessible_folders(pool: &MySqlPool, auth: &AuthUser) -> AppResult<Vec<Folder>> {
    let all: Vec<Folder> = sqlx::query_as("SELECT * FROM folders ORDER BY name ASC")
        .fetch_all(pool)
        .await?;
    if auth.is_superadmin() {
        return Ok(all);
    }
    let mut out = Vec::new();
    for f in all {
        if can_access_folder(pool, auth, &f.id).await? {
            out.push(f);
        }
    }
    Ok(out)
}

/// Path folder, mis. "/Keuangan/2026" — dibangun dari rantai parent.
pub fn folder_path(folder: &Folder, all: &[Folder]) -> String {
    let mut parts = vec![folder.name.clone()];
    let mut current = folder;
    let mut guard = 0;
    while let Some(pid) = &current.parent_id {
        guard += 1;
        if guard > 50 {
            break;
        }
        match all.iter().find(|f| &f.id == pid) {
            Some(parent) => {
                parts.push(parent.name.clone());
                current = parent;
            }
            None => break,
        }
    }
    parts.reverse();
    format!("/{}", parts.join("/"))
}

async fn folder_response(pool: &MySqlPool, folder: &Folder, all: &[Folder]) -> AppResult<FolderResponse> {
    let (count, total): (i64, i64) = sqlx::query_as(
        "SELECT CAST(COUNT(*) AS SIGNED), CAST(COALESCE(SUM(file_size), 0) AS SIGNED) \
         FROM documents WHERE folder_id = ? AND deleted_at IS NULL",
    )
    .bind(&folder.id)
    .fetch_one(pool)
    .await?;
    let roles: Vec<crate::models::Role> = sqlx::query_as(
        "SELECT r.*, CAST(COUNT(ur.user_id) AS SIGNED) AS user_count \
         FROM roles r JOIN folder_roles fr ON fr.role_id = r.id \
         LEFT JOIN user_roles ur ON ur.role_id = r.id \
         WHERE fr.folder_id = ? GROUP BY r.id ORDER BY r.name ASC",
    )
    .bind(&folder.id)
    .fetch_all(pool)
    .await?;
    Ok(FolderResponse {
        id: folder.id.clone(),
        name: folder.name.clone(),
        parent_id: folder.parent_id.clone(),
        path: folder_path(folder, all),
        quota_gb: folder.quota_gb,
        file_count: count,
        total_bytes: total,
        roles: roles.iter().map(RoleResponse::from).collect(),
        created_at: folder.created_at,
    })
}

/// Tolak upload bila folder sudah mencapai kuotanya (dokumen langsung di folder ini).
pub async fn check_folder_quota(pool: &MySqlPool, folder_id: &str, add_bytes: i64) -> AppResult<()> {
    let quota: Option<Option<i64>> =
        sqlx::query_scalar("SELECT quota_gb FROM folders WHERE id = ?")
            .bind(folder_id)
            .fetch_optional(pool)
            .await?;
    let Some(quota_gb) = quota.flatten() else {
        return Ok(());
    };
    let used: i64 = sqlx::query_scalar(
        "SELECT CAST(COALESCE(SUM(file_size), 0) AS SIGNED) FROM documents \
         WHERE folder_id = ? AND deleted_at IS NULL",
    )
    .bind(folder_id)
    .fetch_one(pool)
    .await?;
    if used + add_bytes > quota_gb * 1_000_000_000 {
        return Err(AppError::PayloadTooLarge(format!(
            "Kuota folder penuh ({quota_gb} GB terpakai {used} byte)"
        )));
    }
    Ok(())
}

async fn find_folder(pool: &MySqlPool, id: &str) -> AppResult<Folder> {
    let folder: Option<Folder> = sqlx::query_as("SELECT * FROM folders WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    folder.ok_or_else(|| AppError::NotFound("Folder tidak ditemukan".into()))
}

// ---------- Handlers ----------

pub async fn list_folders(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    let all: Vec<Folder> = sqlx::query_as("SELECT * FROM folders ORDER BY name ASC")
        .fetch_all(pool.as_ref())
        .await?;
    let accessible = list_accessible_folders(pool.as_ref(), &auth).await?;
    let mut resp = Vec::with_capacity(accessible.len());
    for f in &accessible {
        resp.push(folder_response(pool.as_ref(), f, &all).await?);
    }
    Ok(HttpResponse::Ok().json(resp))
}

#[derive(Debug, Deserialize, Validate)]
pub struct FolderRequest {
    #[validate(length(min = 1, message = "Nama folder wajib diisi"))]
    pub name: String,
    pub parent_id: Option<String>,
    pub quota_gb: Option<i64>,
    pub role_ids: Option<Vec<String>>,
}

async fn set_folder_roles(pool: &MySqlPool, folder_id: &str, role_ids: &[String]) -> AppResult<()> {
    sqlx::query("DELETE FROM folder_roles WHERE folder_id = ?")
        .bind(folder_id)
        .execute(pool)
        .await?;
    for rid in role_ids {
        sqlx::query("INSERT IGNORE INTO folder_roles (folder_id, role_id) VALUES (?, ?)")
            .bind(folder_id)
            .bind(rid)
            .execute(pool)
            .await?;
    }
    Ok(())
}

pub async fn create_folder(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<FolderRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    if let Some(pid) = &body.parent_id {
        find_folder(pool.as_ref(), pid).await?;
    }
    let id = Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO folders (id, name, parent_id, owner_id, quota_gb) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(body.name.trim())
    .bind(&body.parent_id)
    .bind(&auth.id)
    .bind(body.quota_gb)
    .execute(pool.as_ref())
    .await?;
    set_folder_roles(pool.as_ref(), &id, &body.role_ids.clone().unwrap_or_default()).await?;
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "folder.create",
        "folder",
        Some(&id),
        body.name.trim(),
        None,
    )
    .await;
    let all: Vec<Folder> = sqlx::query_as("SELECT * FROM folders ORDER BY name ASC")
        .fetch_all(pool.as_ref())
        .await?;
    let created = find_folder(pool.as_ref(), &id).await?;
    Ok(HttpResponse::Created().json(folder_response(pool.as_ref(), &created, &all).await?))
}

pub async fn update_folder(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<FolderRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let folder = find_folder(pool.as_ref(), &path).await?;
    if let Some(pid) = &body.parent_id {
        if pid == &folder.id {
            return Err(AppError::BadRequest("Folder tidak bisa menjadi induk dirinya sendiri".into()));
        }
        find_folder(pool.as_ref(), pid).await?;
    }
    sqlx::query("UPDATE folders SET name = ?, parent_id = ?, quota_gb = ? WHERE id = ?")
        .bind(body.name.trim())
        .bind(&body.parent_id)
        .bind(body.quota_gb)
        .bind(&folder.id)
        .execute(pool.as_ref())
        .await?;
    if let Some(role_ids) = &body.role_ids {
        set_folder_roles(pool.as_ref(), &folder.id, role_ids).await?;
    }
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "folder.update",
        "folder",
        Some(&folder.id),
        body.name.trim(),
        None,
    )
    .await;
    let all: Vec<Folder> = sqlx::query_as("SELECT * FROM folders ORDER BY name ASC")
        .fetch_all(pool.as_ref())
        .await?;
    let updated = find_folder(pool.as_ref(), &folder.id).await?;
    Ok(HttpResponse::Ok().json(folder_response(pool.as_ref(), &updated, &all).await?))
}

pub async fn delete_folder(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    let folder = find_folder(pool.as_ref(), &path).await?;
    let all: Vec<Folder> = sqlx::query_as("SELECT * FROM folders")
        .fetch_all(pool.as_ref())
        .await?;
    // Kumpulkan folder ini + semua turunannya.
    let mut ids = vec![folder.id.clone()];
    let mut frontier = vec![folder.id.clone()];
    while let Some(current) = frontier.pop() {
        for f in &all {
            if f.parent_id.as_deref() == Some(current.as_str()) && !ids.contains(&f.id) {
                ids.push(f.id.clone());
                frontier.push(f.id.clone());
            }
        }
    }
    // Dokumen di dalamnya tidak ikut terhapus: folder_id dikosongkan.
    for fid in &ids {
        sqlx::query("UPDATE documents SET folder_id = NULL WHERE folder_id = ?")
            .bind(fid)
            .execute(pool.as_ref())
            .await?;
    }
    // Hapus dari yang paling dalam; FK cascade membersihkan folder_roles.
    sqlx::query("DELETE FROM folders WHERE id = ?")
        .bind(&folder.id)
        .execute(pool.as_ref())
        .await?;
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "folder.delete",
        "folder",
        Some(&folder.id),
        &folder.name,
        Some(format!("{} folder terhapus (termasuk subfolder)", ids.len())),
    )
    .await;
    Ok(HttpResponse::NoContent().finish())
}

#[derive(Debug, Serialize)]
pub struct FolderContents {
    pub folder: FolderResponse,
    pub subfolders: Vec<FolderResponse>,
    pub documents: Vec<Document>,
}

pub async fn get_folder_contents(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    let folder = find_folder(pool.as_ref(), &path).await?;
    if !can_access_folder(pool.as_ref(), &auth, &folder.id).await? {
        return Err(AppError::Forbidden(
            "Kamu tidak punya akses ke folder ini".into(),
        ));
    }
    let all: Vec<Folder> = sqlx::query_as("SELECT * FROM folders ORDER BY name ASC")
        .fetch_all(pool.as_ref())
        .await?;
    let mut subfolders = Vec::new();
    for f in &all {
        if f.parent_id.as_deref() == Some(folder.id.as_str())
            && can_access_folder(pool.as_ref(), &auth, &f.id).await?
        {
            subfolders.push(folder_response(pool.as_ref(), f, &all).await?);
        }
    }
    let docs: Vec<Document> = sqlx::query_as(
        "SELECT d.*, u.name AS owner_name, f.name AS folder_name \
         FROM documents d JOIN users u ON u.id = d.user_id \
         LEFT JOIN folders f ON f.id = d.folder_id \
         WHERE d.folder_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC",
    )
    .bind(&folder.id)
    .fetch_all(pool.as_ref())
    .await?;
    // Hormati kepemilikan: user biasa hanya melihat dokumennya di folder ini.
    let docs: Vec<Document> = if auth.can_view_all() {
        docs
    } else {
        docs.into_iter().filter(|d| d.user_id == auth.id).collect()
    };
    Ok(HttpResponse::Ok().json(FolderContents {
        folder: folder_response(pool.as_ref(), &folder, &all).await?,
        subfolders,
        documents: docs,
    }))
}

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/folders")
            .route("", web::get().to(list_folders))
            .route("", web::post().to(create_folder))
            .route("/{id}", web::put().to(update_folder))
            .route("/{id}", web::delete().to(delete_folder))
            .route("/{id}/contents", web::get().to(get_folder_contents)),
    );
}
