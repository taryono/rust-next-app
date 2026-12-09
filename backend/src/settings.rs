//! Pengaturan aplikasi (app_settings) + endpoint halaman Pengaturan:
//! konfigurasi efektif untuk upload, kuota penyimpanan per divisi/folder,
//! kebijakan sistem, dan daftar ekstensi yang diizinkan.
//!
//! Nilai di tabel app_settings menimpa default dari env/konstanta.

use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use sqlx::MySqlPool;

use crate::{
    admin::disk_usage,
    auth::AuthUser,
    config::Config,
    crud::UPLOAD_DIR,
    errors::{AppError, AppResult},
    files,
    folders::Folder,
};

pub const KEY_MAX_FILE_MB: &str = "max_file_mb";
pub const KEY_DOC_EXT: &str = "document_extensions";
pub const KEY_IMG_EXT: &str = "image_extensions";
pub const KEY_WARN_PERCENT: &str = "capacity_warn_percent";
pub const KEY_TRASH_DAYS: &str = "trash_retention_days";

pub async fn get_setting(pool: &MySqlPool, key: &str) -> Option<String> {
    sqlx::query_scalar("SELECT setting_value FROM app_settings WHERE setting_key = ?")
        .bind(key)
        .fetch_optional(pool)
        .await
        .ok()
        .flatten()
}

pub async fn set_setting(pool: &MySqlPool, key: &str, value: &str) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) \
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
    )
    .bind(key)
    .bind(value)
    .execute(pool)
    .await?;
    Ok(())
}

async fn get_i64(pool: &MySqlPool, key: &str, default: i64) -> i64 {
    get_setting(pool, key)
        .await
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// Batas ukuran file efektif: nilai UI bila ada, jika tidak dari env.
pub async fn effective_max_upload_mb(pool: &MySqlPool, config: &Config) -> i64 {
    get_i64(pool, KEY_MAX_FILE_MB, config.max_upload_mb).await
}

fn parse_ext_list(raw: &str) -> Vec<String> {
    raw.split(',')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect()
}

pub async fn document_extensions(pool: &MySqlPool) -> Vec<String> {
    match get_setting(pool, KEY_DOC_EXT).await {
        Some(raw) => parse_ext_list(&raw),
        None => files::DOCUMENT_EXTENSIONS.iter().map(|s| s.to_string()).collect(),
    }
}

pub async fn image_extensions(pool: &MySqlPool) -> Vec<String> {
    match get_setting(pool, KEY_IMG_EXT).await {
        Some(raw) => parse_ext_list(&raw),
        None => files::IMAGE_EXTENSIONS.iter().map(|s| s.to_string()).collect(),
    }
}

pub async fn trash_retention_days(pool: &MySqlPool) -> i64 {
    get_i64(pool, KEY_TRASH_DAYS, 30).await
}

pub async fn capacity_warn_percent(pool: &MySqlPool) -> i64 {
    get_i64(pool, KEY_WARN_PERCENT, 85).await
}

fn require_admin(auth: &AuthUser) -> AppResult<()> {
    if auth.can_view_all() {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Hanya admin/superadmin yang boleh membuka pengaturan".into(),
        ))
    }
}

// ---------- GET /api/config — konfigurasi publik untuk user login ----------

pub async fn app_config(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    _auth: AuthUser,
) -> AppResult<HttpResponse> {
    Ok(HttpResponse::Ok().json(serde_json::json!({
        "max_upload_mb": effective_max_upload_mb(pool.as_ref(), &config).await,
    })))
}

// ---------- Kuota penyimpanan ----------

#[derive(Debug, Serialize)]
pub struct DivisionQuota {
    pub folder_id: String,
    pub name: String,
    pub path: String,
    pub used_bytes: i64,
    pub file_count: i64,
    pub quota_gb: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct StorageSettings {
    pub disk_total_bytes: u64,
    pub disk_free_bytes: u64,
    pub disk_used_bytes: u64,
    /// Batas total alokasi divisi: 80% kapasitas disk.
    pub max_alloc_bytes: u64,
    pub allocated_bytes: i64,
    pub divisions: Vec<DivisionQuota>,
    pub max_file_mb: i64,
    pub capacity_warn_percent: i64,
    pub trash_retention_days: i64,
}

/// Statistik pemakaian subtree folder (folder + semua turunannya).
async fn division_stats(pool: &MySqlPool) -> AppResult<Vec<DivisionQuota>> {
    let all: Vec<Folder> = sqlx::query_as("SELECT * FROM folders ORDER BY name ASC")
        .fetch_all(pool)
        .await?;
    let docs: Vec<(Option<String>, i64)> = sqlx::query_as(
        "SELECT folder_id, file_size FROM documents WHERE deleted_at IS NULL AND folder_id IS NOT NULL",
    )
    .fetch_all(pool)
    .await?;

    let mut out = Vec::new();
    for root in all.iter().filter(|f| f.parent_id.is_none()) {
        // Kumpulkan id subtree.
        let mut ids = vec![root.id.clone()];
        let mut frontier = vec![root.id.clone()];
        while let Some(cur) = frontier.pop() {
            for f in &all {
                if f.parent_id.as_deref() == Some(cur.as_str()) && !ids.contains(&f.id) {
                    ids.push(f.id.clone());
                    frontier.push(f.id.clone());
                }
            }
        }
        let mut used = 0i64;
        let mut count = 0i64;
        for (fid, size) in &docs {
            if let Some(fid) = fid {
                if ids.contains(fid) {
                    used += size;
                    count += 1;
                }
            }
        }
        out.push(DivisionQuota {
            folder_id: root.id.clone(),
            name: root.name.clone(),
            path: crate::folders::folder_path(root, &all),
            used_bytes: used,
            file_count: count,
            quota_gb: root.quota_gb,
        });
    }
    Ok(out)
}

pub async fn get_storage(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    auth: AuthUser,
) -> AppResult<HttpResponse> {
    require_admin(&auth)?;
    let (total, free) = disk_usage(UPLOAD_DIR).unwrap_or((0, 0));
    let divisions = division_stats(pool.as_ref()).await?;
    let allocated: i64 = divisions.iter().filter_map(|d| d.quota_gb).sum::<i64>() * 1_000_000_000;
    Ok(HttpResponse::Ok().json(StorageSettings {
        disk_total_bytes: total,
        disk_free_bytes: free,
        disk_used_bytes: total.saturating_sub(free),
        max_alloc_bytes: total * 80 / 100,
        allocated_bytes: allocated,
        divisions,
        max_file_mb: effective_max_upload_mb(pool.as_ref(), &config).await,
        capacity_warn_percent: capacity_warn_percent(pool.as_ref()).await,
        trash_retention_days: trash_retention_days(pool.as_ref()).await,
    }))
}

#[derive(Debug, Deserialize)]
pub struct QuotaItem {
    pub folder_id: String,
    pub quota_gb: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct SaveQuotasRequest {
    pub quotas: Vec<QuotaItem>,
}

pub async fn save_quotas(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<SaveQuotasRequest>,
) -> AppResult<HttpResponse> {
    require_admin(&auth)?;
    // Terapkan ke map kuota folder induk saat ini, lalu validasi total <= 80% disk.
    let roots: Vec<(String, Option<i64>)> =
        sqlx::query_as("SELECT id, quota_gb FROM folders WHERE parent_id IS NULL")
            .fetch_all(pool.as_ref())
            .await?;
    let mut totals: std::collections::HashMap<String, Option<i64>> = roots.into_iter().collect();
    for item in &body.quotas {
        if let Some(slot) = totals.get_mut(&item.folder_id) {
            *slot = item.quota_gb;
        }
    }
    let (total_disk, _) = disk_usage(UPLOAD_DIR).unwrap_or((0, 0));
    let max_alloc = (total_disk * 80 / 100) as i64;
    let allocated: i64 = totals.values().filter_map(|q| *q).sum::<i64>() * 1_000_000_000;
    if allocated > max_alloc {
        return Err(AppError::BadRequest(format!(
            "Total alokasi divisi ({:.1} GB) melebihi batas 80% kapasitas disk ({:.1} GB)",
            allocated as f64 / 1e9,
            max_alloc as f64 / 1e9
        )));
    }
    for item in &body.quotas {
        sqlx::query("UPDATE folders SET quota_gb = ? WHERE id = ?")
            .bind(item.quota_gb)
            .bind(&item.folder_id)
            .execute(pool.as_ref())
            .await?;
    }
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "settings.quota_update",
        "settings",
        None,
        "kuota divisi",
        Some(format!("total alokasi {allocated} byte dari maks {max_alloc} byte")),
    )
    .await;
    Ok(HttpResponse::Ok().json(serde_json::json!({ "ok": true })))
}

#[derive(Debug, Deserialize)]
pub struct SavePolicyRequest {
    pub max_file_mb: i64,
    pub capacity_warn_percent: i64,
    pub trash_retention_days: i64,
}

pub async fn save_policy(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<SavePolicyRequest>,
) -> AppResult<HttpResponse> {
    require_admin(&auth)?;
    if !(1..=10240).contains(&body.max_file_mb) {
        return Err(AppError::BadRequest("Maksimal ukuran per file harus 1–10240 MB".into()));
    }
    if !(1..=100).contains(&body.capacity_warn_percent) {
        return Err(AppError::BadRequest("Peringatan kapasitas harus 1–100%".into()));
    }
    if !(1..=3650).contains(&body.trash_retention_days) {
        return Err(AppError::BadRequest("Masa simpan sampah harus 1–3650 hari".into()));
    }
    set_setting(pool.as_ref(), KEY_MAX_FILE_MB, &body.max_file_mb.to_string()).await?;
    set_setting(pool.as_ref(), KEY_WARN_PERCENT, &body.capacity_warn_percent.to_string()).await?;
    set_setting(pool.as_ref(), KEY_TRASH_DAYS, &body.trash_retention_days.to_string()).await?;
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "settings.policy_update",
        "settings",
        None,
        "kebijakan sistem",
        Some(format!(
            "maks file {} MB, peringatan {}%, retensi sampah {} hari",
            body.max_file_mb, body.capacity_warn_percent, body.trash_retention_days
        )),
    )
    .await;
    Ok(HttpResponse::Ok().json(serde_json::json!({ "ok": true })))
}

// ---------- Ekstensi yang diizinkan ----------

#[derive(Debug, Serialize, Deserialize)]
pub struct ExtensionsPayload {
    pub document: Vec<String>,
    pub image: Vec<String>,
}

pub async fn get_extensions(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
) -> AppResult<HttpResponse> {
    require_admin(&auth)?;
    Ok(HttpResponse::Ok().json(ExtensionsPayload {
        document: document_extensions(pool.as_ref()).await,
        image: image_extensions(pool.as_ref()).await,
    }))
}

fn sanitize_extensions(list: &[String], label: &str) -> AppResult<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    for raw in list {
        let ext = raw.trim().trim_start_matches('.').to_lowercase();
        if ext.is_empty() {
            continue;
        }
        if ext.len() > 10 || !ext.chars().all(|c| c.is_ascii_alphanumeric()) {
            return Err(AppError::BadRequest(format!(
                "Ekstensi {label} tidak valid: '{raw}' (huruf/angka saja, maks 10 karakter)"
            )));
        }
        if !out.contains(&ext) {
            out.push(ext);
        }
    }
    if out.is_empty() {
        return Err(AppError::BadRequest(format!(
            "Daftar ekstensi {label} tidak boleh kosong"
        )));
    }
    Ok(out)
}

pub async fn save_extensions(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<ExtensionsPayload>,
) -> AppResult<HttpResponse> {
    require_admin(&auth)?;
    let document = sanitize_extensions(&body.document, "dokumen")?;
    let image = sanitize_extensions(&body.image, "gambar")?;
    set_setting(pool.as_ref(), KEY_DOC_EXT, &document.join(",")).await?;
    set_setting(pool.as_ref(), KEY_IMG_EXT, &image.join(",")).await?;
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "settings.extensions_update",
        "settings",
        None,
        "ekstensi diizinkan",
        Some(format!("dokumen: {}; gambar: {}", document.join(","), image.join(","))),
    )
    .await;
    Ok(HttpResponse::Ok().json(ExtensionsPayload { document, image }))
}

pub fn routes(cfg: &mut web::ServiceConfig) {
    // Rute datar (tanpa scope "/admin") agar tidak menabrak scope "/admin"
    // milik admin::routes — dua scope dengan awalan sama membuat rute di
    // scope kedua berisiko 404.
    cfg.route("/config", web::get().to(app_config))
        .route("/admin/storage", web::get().to(get_storage))
        .route("/admin/storage/quotas", web::put().to(save_quotas))
        .route("/admin/storage/policy", web::put().to(save_policy))
        .route("/admin/extensions", web::get().to(get_extensions))
        .route("/admin/extensions", web::put().to(save_extensions));
}
