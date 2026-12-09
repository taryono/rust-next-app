use actix_web::{web, HttpResponse};
use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};
use sqlx::MySqlPool;
use validator::Validate;

use crate::{
    audit::AuditLog,
    auth::AuthUser,
    config::Config,
    errors::{AppError, AppResult},
    files,
    models::{AdminUserResponse, RoleResponse, User, UserResponse},
    uploads::CHUNK_SIZE,
};

fn require_superadmin(auth: &AuthUser) -> AppResult<()> {
    if auth.is_superadmin() {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Hanya superadmin yang boleh mengakses ini".into(),
        ))
    }
}

// ---------- Manajemen user (superadmin) ----------

async fn admin_user_response(pool: &MySqlPool, user: &User) -> AppResult<AdminUserResponse> {
    let roles = crate::roles::roles_of_user(pool, &user.id).await?;
    Ok(AdminUserResponse {
        id: user.id.clone(),
        name: user.name.clone(),
        email: user.email.clone(),
        role: user.role.clone(),
        roles: roles.iter().map(RoleResponse::from).collect(),
        created_at: user.created_at,
    })
}

pub async fn list_users(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    let users: Vec<User> = sqlx::query_as("SELECT * FROM users ORDER BY created_at ASC")
        .fetch_all(pool.as_ref())
        .await?;
    let mut resp = Vec::with_capacity(users.len());
    for u in &users {
        resp.push(admin_user_response(pool.as_ref(), u).await?);
    }
    Ok(HttpResponse::Ok().json(resp))
}

#[derive(Debug, Deserialize, Validate)]
pub struct CreateUserRequest {
    #[validate(length(min = 2, message = "Nama minimal 2 karakter"))]
    pub name: String,
    #[validate(email(message = "Format email tidak valid"))]
    pub email: String,
    #[validate(length(min = 8, message = "Password minimal 8 karakter"))]
    pub password: String,
    pub role_ids: Option<Vec<String>>,
}

pub async fn create_user(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<CreateUserRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;

    let existing: Option<User> = sqlx::query_as("SELECT * FROM users WHERE email = ?")
        .bind(&body.email)
        .fetch_optional(pool.as_ref())
        .await?;
    if existing.is_some() {
        return Err(AppError::Conflict("Email sudah terdaftar".into()));
    }

    let id = uuid::Uuid::new_v4().to_string();
    sqlx::query("INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)")
        .bind(&id)
        .bind(&body.name)
        .bind(&body.email)
        .bind(crate::auth::hash_password(&body.password)?)
        .bind(crate::models::ROLE_USER)
        .execute(pool.as_ref())
        .await?;

    let role_ids = body.role_ids.clone().unwrap_or_default();
    crate::roles::set_user_roles(pool.as_ref(), &id, &role_ids).await?;

    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "user.create",
        "user",
        Some(&id),
        &body.email,
        Some(format!("dibuat oleh superadmin: {}", body.name)),
    )
    .await;

    let created: User = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(&id)
        .fetch_one(pool.as_ref())
        .await?;
    Ok(HttpResponse::Created().json(admin_user_response(pool.as_ref(), &created).await?))
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateUserRequest {
    #[validate(length(min = 2, message = "Nama minimal 2 karakter"))]
    pub name: String,
    #[validate(email(message = "Format email tidak valid"))]
    pub email: String,
    pub role_ids: Option<Vec<String>>,
}

pub async fn update_user(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<UpdateUserRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let target_id = path.as_str();

    let target: Option<User> = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(target_id)
        .fetch_optional(pool.as_ref())
        .await?;
    let target = target.ok_or_else(|| AppError::NotFound("User tidak ditemukan".into()))?;

    let dup: Option<User> = sqlx::query_as("SELECT * FROM users WHERE email = ? AND id <> ?")
        .bind(&body.email)
        .bind(target_id)
        .fetch_optional(pool.as_ref())
        .await?;
    if dup.is_some() {
        return Err(AppError::Conflict("Email sudah dipakai user lain".into()));
    }

    sqlx::query("UPDATE users SET name = ?, email = ? WHERE id = ?")
        .bind(&body.name)
        .bind(&body.email)
        .bind(target_id)
        .execute(pool.as_ref())
        .await?;

    let mut details = format!("profil diperbarui: {}", body.name);
    if let Some(role_ids) = &body.role_ids {
        // Role baru harus benar-benar ada.
        for rid in role_ids {
            let exists: Option<String> = sqlx::query_scalar("SELECT id FROM roles WHERE id = ?")
                .bind(rid)
                .fetch_optional(pool.as_ref())
                .await?;
            if exists.is_none() {
                return Err(AppError::BadRequest("Ada role_id yang tidak dikenal".into()));
            }
        }
        let old_names: Vec<String> = crate::roles::roles_of_user(pool.as_ref(), target_id)
            .await?
            .iter()
            .map(|r| r.name.clone())
            .collect();
        let primary = crate::roles::set_user_roles(pool.as_ref(), target_id, role_ids).await?;
        if target_id == auth.id && primary != crate::models::ROLE_SUPERADMIN {
            // Jangan sampai superadmin mengunci dirinya sendiri: kembalikan.
            crate::roles::assign_role(pool.as_ref(), target_id, crate::models::ROLE_SUPERADMIN)
                .await?;
            crate::roles::sync_primary_role(pool.as_ref(), target_id).await?;
            return Err(AppError::BadRequest(
                "Kamu tidak bisa menurunkan role akunmu sendiri".into(),
            ));
        }
        let new_names: Vec<String> = crate::roles::roles_of_user(pool.as_ref(), target_id)
            .await?
            .iter()
            .map(|r| r.name.clone())
            .collect();
        if old_names != new_names {
            details = format!("roles [{}] -> [{}]", old_names.join(", "), new_names.join(", "));
            crate::audit::log_action(
                pool.as_ref(),
                &auth,
                "user.role_change",
                "user",
                Some(target_id),
                &target.email,
                Some(details.clone()),
            )
            .await;
        }
    }

    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "user.update",
        "user",
        Some(target_id),
        &body.email,
        Some(details),
    )
    .await;

    let updated: User = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(target_id)
        .fetch_one(pool.as_ref())
        .await?;
    Ok(HttpResponse::Ok().json(admin_user_response(pool.as_ref(), &updated).await?))
}

#[derive(Debug, Deserialize, Validate)]
pub struct SetRoleRequest {
    pub role: String,
}

/// Endpoint lama: ganti role user menjadi satu role (berdasarkan nama di tabel roles).
pub async fn set_user_role(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<SetRoleRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    let role_id = crate::roles::role_id_by_name(pool.as_ref(), &body.role)
        .await?
        .ok_or_else(|| AppError::BadRequest(format!("Role '{}' tidak dikenal", body.role)))?;
    if path.as_str() == auth.id && body.role != crate::models::ROLE_SUPERADMIN {
        return Err(AppError::BadRequest(
            "Kamu tidak bisa menurunkan role akunmu sendiri".into(),
        ));
    }
    let target: Option<User> = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(path.as_str())
        .fetch_optional(pool.as_ref())
        .await?;
    let target = target.ok_or_else(|| AppError::NotFound("User tidak ditemukan".into()))?;

    crate::roles::set_user_roles(pool.as_ref(), &target.id, &[role_id]).await?;

    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "user.role_change",
        "user",
        Some(&target.id),
        &target.email,
        Some(format!("role {} -> {}", target.role, body.role)),
    )
    .await;

    let updated: User = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(&target.id)
        .fetch_one(pool.as_ref())
        .await?;
    Ok(HttpResponse::Ok().json(UserResponse::from(&updated)))
}

// ---------- CRUD roles (superadmin) ----------

pub async fn list_roles(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    let roles = crate::roles::list_all_roles(pool.as_ref()).await?;
    let resp: Vec<RoleResponse> = roles.iter().map(RoleResponse::from).collect();
    Ok(HttpResponse::Ok().json(resp))
}

#[derive(Debug, Deserialize, Validate)]
pub struct RoleRequest {
    #[validate(length(min = 2, max = 50, message = "Nama role 2-50 karakter"))]
    pub name: String,
    pub description: Option<String>,
}

fn normalize_role_name(raw: &str) -> String {
    raw.trim().to_lowercase().replace([' ', '-'], "_")
}

fn valid_role_name(name: &str) -> bool {
    !name.is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

pub async fn create_role(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<RoleRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let name = normalize_role_name(&body.name);
    if !valid_role_name(&name) {
        return Err(AppError::BadRequest(
            "Nama role hanya boleh huruf kecil, angka, dan underscore".into(),
        ));
    }
    if crate::roles::role_id_by_name(pool.as_ref(), &name).await?.is_some() {
        return Err(AppError::Conflict(format!("Role '{name}' sudah ada")));
    }
    let id = uuid::Uuid::new_v4().to_string();
    sqlx::query("INSERT INTO roles (id, name, description) VALUES (?, ?, ?)")
        .bind(&id)
        .bind(&name)
        .bind(&body.description)
        .execute(pool.as_ref())
        .await?;
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "role.create",
        "role",
        Some(&id),
        &name,
        body.description.clone(),
    )
    .await;
    let roles = crate::roles::list_all_roles(pool.as_ref()).await?;
    let created = roles
        .iter()
        .find(|r| r.id == id)
        .ok_or_else(|| AppError::Internal("Role baru tidak ditemukan".into()))?;
    Ok(HttpResponse::Created().json(RoleResponse::from(created)))
}

pub async fn update_role(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<RoleRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let role_id = path.as_str();
    let existing: Option<crate::models::Role> =
        sqlx::query_as("SELECT r.*, 0 AS user_count FROM roles r WHERE r.id = ?")
            .bind(role_id)
            .fetch_optional(pool.as_ref())
            .await?;
    let existing = existing.ok_or_else(|| AppError::NotFound("Role tidak ditemukan".into()))?;

    let name = normalize_role_name(&body.name);
    if crate::roles::is_builtin_role(&existing.name) && name != existing.name {
        return Err(AppError::BadRequest(
            "Nama role bawaan (superadmin/admin/user) tidak boleh diubah".into(),
        ));
    }
    if !valid_role_name(&name) {
        return Err(AppError::BadRequest(
            "Nama role hanya boleh huruf kecil, angka, dan underscore".into(),
        ));
    }
    if name != existing.name
        && crate::roles::role_id_by_name(pool.as_ref(), &name).await?.is_some()
    {
        return Err(AppError::Conflict(format!("Role '{name}' sudah ada")));
    }
    sqlx::query("UPDATE roles SET name = ?, description = ? WHERE id = ?")
        .bind(&name)
        .bind(&body.description)
        .bind(role_id)
        .execute(pool.as_ref())
        .await?;
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "role.update",
        "role",
        Some(role_id),
        &name,
        Some(format!("{} -> {}", existing.name, name)),
    )
    .await;
    let roles = crate::roles::list_all_roles(pool.as_ref()).await?;
    let updated = roles
        .iter()
        .find(|r| r.id == role_id)
        .ok_or_else(|| AppError::Internal("Role tidak ditemukan".into()))?;
    Ok(HttpResponse::Ok().json(RoleResponse::from(updated)))
}

pub async fn delete_role(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    let role_id = path.as_str();
    let existing: Option<crate::models::Role> =
        sqlx::query_as("SELECT r.*, 0 AS user_count FROM roles r WHERE r.id = ?")
            .bind(role_id)
            .fetch_optional(pool.as_ref())
            .await?;
    let existing = existing.ok_or_else(|| AppError::NotFound("Role tidak ditemukan".into()))?;
    if crate::roles::is_builtin_role(&existing.name) {
        return Err(AppError::BadRequest(
            "Role bawaan (superadmin/admin/user) tidak boleh dihapus".into(),
        ));
    }
    // User yang memegang role ini: role utamanya disinkronkan ulang setelah hapus.
    let affected: Vec<String> =
        sqlx::query_scalar("SELECT user_id FROM user_roles WHERE role_id = ?")
            .bind(role_id)
            .fetch_all(pool.as_ref())
            .await?;
    sqlx::query("DELETE FROM roles WHERE id = ?")
        .bind(role_id)
        .execute(pool.as_ref())
        .await?;
    for uid in &affected {
        // Pastikan tidak ada user tanpa role, lalu sinkronkan role utama.
        let count: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM user_roles WHERE user_id = ?")
                .bind(uid)
                .fetch_one(pool.as_ref())
                .await?;
        if count == 0 {
            crate::roles::assign_role(pool.as_ref(), uid, crate::models::ROLE_USER).await?;
        }
        crate::roles::sync_primary_role(pool.as_ref(), uid).await?;
    }
    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "role.delete",
        "role",
        Some(role_id),
        &existing.name,
        Some(format!("{} user terdampak", affected.len())),
    )
    .await;
    Ok(HttpResponse::NoContent().finish())
}

pub async fn delete_user(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    if path.as_str() == auth.id {
        return Err(AppError::BadRequest(
            "Kamu tidak bisa menghapus akunmu sendiri".into(),
        ));
    }
    let target: Option<User> = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(path.as_str())
        .fetch_optional(pool.as_ref())
        .await?;
    let target = target.ok_or_else(|| AppError::NotFound("User tidak ditemukan".into()))?;

    // File milik user ikut dibersihkan dari disk; baris DB terhapus via FK cascade.
    let files: Vec<(String,)> = sqlx::query_as(
        "SELECT file_path FROM documents WHERE user_id = ? \
         UNION SELECT file_path FROM photos WHERE user_id = ?",
    )
    .bind(&target.id)
    .bind(&target.id)
    .fetch_all(pool.as_ref())
    .await?;
    sqlx::query("DELETE FROM users WHERE id = ?")
        .bind(&target.id)
        .execute(pool.as_ref())
        .await?;
    for (p,) in files {
        let _ = std::fs::remove_file(&p);
    }

    crate::audit::log_action(
        pool.as_ref(),
        &auth,
        "user.delete",
        "user",
        Some(&target.id),
        &target.email,
        None,
    )
    .await;

    Ok(HttpResponse::NoContent().finish())
}

// ---------- Log audit (superadmin) ----------

#[derive(Debug, Deserialize)]
pub struct AuditQuery {
    pub action: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

pub async fn list_audit_logs(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    query: web::Query<AuditQuery>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    let limit = query.limit.unwrap_or(100).clamp(1, 500);
    let offset = query.offset.unwrap_or(0).max(0);
    let action = query.action.clone().unwrap_or_default();
    let logs: Vec<AuditLog> = if action.is_empty() {
        sqlx::query_as("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?")
            .bind(limit)
            .bind(offset)
            .fetch_all(pool.as_ref())
            .await?
    } else {
        sqlx::query_as(
            "SELECT * FROM audit_logs WHERE action = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
        )
        .bind(&action)
        .bind(limit)
        .bind(offset)
        .fetch_all(pool.as_ref())
        .await?
    };
    Ok(HttpResponse::Ok().json(logs))
}

// ---------- Dashboard admin (desain ArsipKu) ----------

fn require_view_all(auth: &AuthUser) -> AppResult<()> {
    if auth.can_view_all() {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Hanya admin & superadmin yang boleh mengakses ini".into(),
        ))
    }
}

/// (total, free) byte dari filesystem tempat folder uploads berada.
fn disk_usage(path: &str) -> Option<(u64, u64)> {
    let cpath = std::ffi::CString::new(path).ok()?;
    unsafe {
        let mut stat: libc::statvfs = std::mem::zeroed();
        if libc::statvfs(cpath.as_ptr(), &mut stat) == 0 {
            let total = (stat.f_blocks as u64) * (stat.f_frsize as u64);
            let free = (stat.f_bavail as u64) * (stat.f_frsize as u64);
            Some((total, free))
        } else {
            None
        }
    }
}

fn parse_size_bytes(details: &Option<String>) -> Option<i64> {
    let text = details.as_ref()?;
    let start = text.find("ukuran: ")? + "ukuran: ".len();
    let digits: String = text[start..]
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    digits.parse().ok()
}

#[derive(Debug, Serialize)]
pub struct ChartPoint {
    pub label: String,
    pub value: i64,
}

#[derive(Debug, Serialize)]
pub struct ActivityRow {
    pub file_name: String,
    pub user_name: String,
    pub entity_type: String,
    pub size_bytes: Option<i64>,
    pub created_at: chrono::NaiveDateTime,
}

#[derive(Debug, Serialize)]
pub struct TopUploader {
    pub name: String,
    pub uploads: i64,
}

#[derive(Debug, Serialize)]
pub struct ExtensionStat {
    pub ext: String,
    pub count: i64,
}

#[derive(Debug, Serialize)]
pub struct StorageInfo {
    pub used_bytes: i64,
    pub disk_total_bytes: u64,
    pub disk_free_bytes: u64,
}

#[derive(Debug, Serialize)]
pub struct AdminDashboard {
    pub uploads_today: i64,
    pub total_files: i64,
    pub last_upload: Option<ActivityRow>,
    pub deleted_this_week: i64,
    pub deleted_total: i64,
    pub last_delete: Option<ActivityRow>,
    pub chart_harian: Vec<ChartPoint>,
    pub chart_bulanan: Vec<ChartPoint>,
    pub chart_tahunan: Vec<ChartPoint>,
    pub top_uploaders: Vec<TopUploader>,
    pub top_uploaders_scope: String,
    pub extensions: Vec<ExtensionStat>,
    pub storage: StorageInfo,
    pub recent_uploads: Vec<ActivityRow>,
    pub recent_deletes: Vec<ActivityRow>,
}

const UPLOAD_ACTIONS: &str = "('document.upload','photo.upload')";
const DELETE_ACTIONS: &str = "('document.delete','photo.delete')";

async fn activity_rows(
    pool: &MySqlPool,
    actions: &str,
    limit: i64,
) -> AppResult<Vec<ActivityRow>> {
    let rows: Vec<(String, String, String, Option<String>, chrono::NaiveDateTime)> =
        sqlx::query_as(&format!(
            "SELECT a.entity_name, COALESCE(u.name, a.user_email) AS user_name, a.entity_type, \
             a.details, a.created_at FROM audit_logs a \
             LEFT JOIN users u ON u.id = a.user_id \
             WHERE a.action IN {actions} ORDER BY a.created_at DESC LIMIT ?"
        ))
        .bind(limit)
        .fetch_all(pool)
        .await?;
    Ok(rows
        .into_iter()
        .map(|(file_name, user_name, entity_type, details, created_at)| ActivityRow {
            file_name,
            user_name,
            entity_type,
            size_bytes: parse_size_bytes(&details),
            created_at,
        })
        .collect())
}

pub async fn admin_dashboard(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
) -> AppResult<HttpResponse> {
    require_view_all(&auth)?;
    let pool_ref = pool.as_ref();

    let uploads_today: i64 = sqlx::query_scalar(&format!(
        "SELECT COUNT(*) FROM audit_logs WHERE action IN {UPLOAD_ACTIONS} AND DATE(created_at) = CURDATE()"
    ))
    .fetch_one(pool_ref)
    .await?;
    let docs: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM documents WHERE deleted_at IS NULL")
            .fetch_one(pool_ref)
            .await?;
    let photos: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM photos WHERE deleted_at IS NULL")
        .fetch_one(pool_ref)
        .await?;

    let deleted_this_week: i64 = sqlx::query_scalar(&format!(
        "SELECT COUNT(*) FROM audit_logs WHERE action IN {DELETE_ACTIONS} AND created_at >= CURDATE() - INTERVAL 7 DAY"
    ))
    .fetch_one(pool_ref)
    .await?;
    let deleted_total: i64 = sqlx::query_scalar(&format!(
        "SELECT COUNT(*) FROM audit_logs WHERE action IN {DELETE_ACTIONS}"
    ))
    .fetch_one(pool_ref)
    .await?;

    let recent_uploads = activity_rows(pool_ref, UPLOAD_ACTIONS, 20).await?;
    let recent_deletes = activity_rows(pool_ref, DELETE_ACTIONS, 20).await?;
    let last_upload = recent_uploads.first().map(|r| ActivityRow {
        file_name: r.file_name.clone(),
        user_name: r.user_name.clone(),
        entity_type: r.entity_type.clone(),
        size_bytes: r.size_bytes,
        created_at: r.created_at,
    });
    let last_delete = recent_deletes.first().map(|r| ActivityRow {
        file_name: r.file_name.clone(),
        user_name: r.user_name.clone(),
        entity_type: r.entity_type.clone(),
        size_bytes: r.size_bytes,
        created_at: r.created_at,
    });

    // Grafik harian: 7 hari terakhir (termasuk hari ini)
    let daily: Vec<(NaiveDate, i64)> = sqlx::query_as(&format!(
        "SELECT DATE(created_at) AS d, COUNT(*) AS c FROM audit_logs \
         WHERE action IN {UPLOAD_ACTIONS} AND created_at >= CURDATE() - INTERVAL 6 DAY \
         GROUP BY DATE(created_at)"
    ))
    .fetch_all(pool_ref)
    .await?;
    let today = chrono::Local::now().date_naive();
    let day_labels = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
    let chart_harian: Vec<ChartPoint> = (0..7)
        .map(|i| {
            let date = today - chrono::Duration::days(6 - i);
            let value = daily
                .iter()
                .find(|(d, _)| *d == date)
                .map(|(_, c)| *c)
                .unwrap_or(0);
            ChartPoint {
                label: day_labels[date.weekday().num_days_from_monday() as usize].to_string(),
                value,
            }
        })
        .collect();

    // Grafik bulanan: 12 bulan tahun berjalan
    let monthly: Vec<(i32, i64)> = sqlx::query_as(&format!(
        "SELECT MONTH(created_at) AS m, COUNT(*) AS c FROM audit_logs \
         WHERE action IN {UPLOAD_ACTIONS} AND YEAR(created_at) = YEAR(CURDATE()) GROUP BY MONTH(created_at)"
    ))
    .fetch_all(pool_ref)
    .await?;
    let month_labels = [
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
    ];
    let chart_bulanan: Vec<ChartPoint> = (1..=12i32)
        .map(|m| ChartPoint {
            label: month_labels[(m - 1) as usize].to_string(),
            value: monthly
                .iter()
                .find(|(mm, _)| *mm == m)
                .map(|(_, c)| *c)
                .unwrap_or(0),
        })
        .collect();

    // Grafik tahunan: 5 tahun terakhir
    let yearly: Vec<(i32, i64)> = sqlx::query_as(&format!(
        "SELECT YEAR(created_at) AS y, COUNT(*) AS c FROM audit_logs \
         WHERE action IN {UPLOAD_ACTIONS} GROUP BY YEAR(created_at)"
    ))
    .fetch_all(pool_ref)
    .await?;
    let this_year = today.year();
    let chart_tahunan: Vec<ChartPoint> = ((this_year - 4)..=this_year)
        .map(|y| ChartPoint {
            label: y.to_string(),
            value: yearly
                .iter()
                .find(|(yy, _)| *yy == y)
                .map(|(_, c)| *c)
                .unwrap_or(0),
        })
        .collect();

    // Top uploader bulan ini; bila kosong, tampilkan sepanjang waktu.
    let mut top: Vec<(String, i64)> = sqlx::query_as(&format!(
        "SELECT COALESCE(u.name, a.user_email) AS name, COUNT(*) AS c FROM audit_logs a \
         LEFT JOIN users u ON u.id = a.user_id \
         WHERE a.action IN {UPLOAD_ACTIONS} AND a.created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01') \
         GROUP BY COALESCE(u.name, a.user_email) ORDER BY c DESC LIMIT 5"
    ))
    .fetch_all(pool_ref)
    .await?;
    let mut scope = "bulan ini".to_string();
    if top.is_empty() {
        top = sqlx::query_as(&format!(
            "SELECT COALESCE(u.name, a.user_email) AS name, COUNT(*) AS c FROM audit_logs a \
             LEFT JOIN users u ON u.id = a.user_id \
             WHERE a.action IN {UPLOAD_ACTIONS} GROUP BY COALESCE(u.name, a.user_email) ORDER BY c DESC LIMIT 5"
        ))
        .fetch_all(pool_ref)
        .await?;
        scope = "sepanjang waktu".to_string();
    }
    let top_uploaders = top
        .into_iter()
        .map(|(name, uploads)| TopUploader { name, uploads })
        .collect();

    // Distribusi ekstensi dari dokumen + foto aktif
    let names: Vec<(String,)> = sqlx::query_as(
        "SELECT file_name FROM documents WHERE deleted_at IS NULL \
         UNION ALL SELECT file_name FROM photos WHERE deleted_at IS NULL",
    )
    .fetch_all(pool_ref)
    .await?;
    let mut counts: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
    for (name,) in &names {
        let ext = files::extension_of(name);
        let key = if ext.is_empty() {
            "(lainnya)".to_string()
        } else {
            format!(".{ext}")
        };
        *counts.entry(key).or_default() += 1;
    }
    let mut ext_vec: Vec<(String, i64)> = counts.into_iter().collect();
    ext_vec.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    let mut extensions: Vec<ExtensionStat> = ext_vec
        .iter()
        .take(4)
        .map(|(ext, count)| ExtensionStat {
            ext: ext.clone(),
            count: *count,
        })
        .collect();
    let rest: i64 = ext_vec.iter().skip(4).map(|(_, c)| *c).sum();
    if rest > 0 {
        extensions.push(ExtensionStat {
            ext: "lainnya".to_string(),
            count: rest,
        });
    }

    // Penyimpanan: total ukuran file aktif vs kapasitas disk
    let used_docs: i64 = sqlx::query_scalar(
        "SELECT CAST(COALESCE(SUM(file_size), 0) AS SIGNED) FROM documents WHERE deleted_at IS NULL",
    )
    .fetch_one(pool_ref)
    .await?;
    let used_photos: i64 = sqlx::query_scalar(
        "SELECT CAST(COALESCE(SUM(file_size), 0) AS SIGNED) FROM photos WHERE deleted_at IS NULL",
    )
    .fetch_one(pool_ref)
    .await?;
    let (disk_total, disk_free) = disk_usage(crate::crud::UPLOAD_DIR).unwrap_or((0, 0));

    Ok(HttpResponse::Ok().json(AdminDashboard {
        uploads_today,
        total_files: docs + photos,
        last_upload,
        deleted_this_week,
        deleted_total,
        last_delete,
        chart_harian,
        chart_bulanan,
        chart_tahunan,
        top_uploaders,
        top_uploaders_scope: scope,
        extensions,
        storage: StorageInfo {
            used_bytes: used_docs + used_photos,
            disk_total_bytes: disk_total,
            disk_free_bytes: disk_free,
        },
        recent_uploads,
        recent_deletes,
    }))
}

// ---------- Pengaturan sistem (admin) ----------

#[derive(Debug, Serialize)]
pub struct AdminSettings {
    pub max_upload_mb: i64,
    pub chunk_size_mb: i64,
    pub document_extensions: Vec<String>,
    pub image_extensions: Vec<String>,
    pub storage: StorageInfo,
    pub total_users: i64,
}

pub async fn admin_settings(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    auth: AuthUser,
) -> AppResult<HttpResponse> {
    require_view_all(&auth)?;
    let used_docs: i64 = sqlx::query_scalar(
        "SELECT CAST(COALESCE(SUM(file_size), 0) AS SIGNED) FROM documents WHERE deleted_at IS NULL",
    )
    .fetch_one(pool.as_ref())
    .await?;
    let used_photos: i64 = sqlx::query_scalar(
        "SELECT CAST(COALESCE(SUM(file_size), 0) AS SIGNED) FROM photos WHERE deleted_at IS NULL",
    )
    .fetch_one(pool.as_ref())
    .await?;
    let (disk_total, disk_free) = disk_usage(crate::crud::UPLOAD_DIR).unwrap_or((0, 0));
    let total_users: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool.as_ref())
        .await?;
    Ok(HttpResponse::Ok().json(AdminSettings {
        max_upload_mb: config.max_upload_mb,
        chunk_size_mb: CHUNK_SIZE / (1024 * 1024),
        document_extensions: files::DOCUMENT_EXTENSIONS
            .iter()
            .map(|s| s.to_string())
            .collect(),
        image_extensions: files::IMAGE_EXTENSIONS
            .iter()
            .map(|s| s.to_string())
            .collect(),
        storage: StorageInfo {
            used_bytes: used_docs + used_photos,
            disk_total_bytes: disk_total,
            disk_free_bytes: disk_free,
        },
        total_users,
    }))
}

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/admin")
            .route("/dashboard", web::get().to(admin_dashboard))
            .route("/settings", web::get().to(admin_settings))
            .route("/users", web::get().to(list_users))
            .route("/users", web::post().to(create_user))
            .route("/users/{id}", web::put().to(update_user))
            .route("/users/{id}/role", web::put().to(set_user_role))
            .route("/users/{id}", web::delete().to(delete_user))
            .route("/roles", web::get().to(list_roles))
            .route("/roles", web::post().to(create_role))
            .route("/roles/{id}", web::put().to(update_role))
            .route("/roles/{id}", web::delete().to(delete_role)),
    )
    .route("/audit-logs", web::get().to(list_audit_logs));
}
