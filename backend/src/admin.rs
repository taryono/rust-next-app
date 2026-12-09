use actix_web::{web, HttpResponse};
use serde::Deserialize;
use sqlx::MySqlPool;
use validator::Validate;

use crate::{
    audit::AuditLog,
    auth::AuthUser,
    errors::{AppError, AppResult},
    models::{is_valid_role, User, UserResponse},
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

pub async fn list_users(pool: web::Data<MySqlPool>, auth: AuthUser) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    let users: Vec<User> = sqlx::query_as("SELECT * FROM users ORDER BY created_at ASC")
        .fetch_all(pool.as_ref())
        .await?;
    let resp: Vec<UserResponse> = users.iter().map(UserResponse::from).collect();
    Ok(HttpResponse::Ok().json(resp))
}

#[derive(Debug, Deserialize, Validate)]
pub struct SetRoleRequest {
    pub role: String,
}

pub async fn set_user_role(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    path: web::Path<String>,
    body: web::Json<SetRoleRequest>,
) -> AppResult<HttpResponse> {
    require_superadmin(&auth)?;
    if !is_valid_role(&body.role) {
        return Err(AppError::BadRequest(
            "Role tidak valid (superadmin, admin, atau user)".into(),
        ));
    }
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

    sqlx::query("UPDATE users SET role = ? WHERE id = ?")
        .bind(&body.role)
        .bind(&target.id)
        .execute(pool.as_ref())
        .await?;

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

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/admin")
            .route("/users", web::get().to(list_users))
            .route("/users/{id}/role", web::put().to(set_user_role))
            .route("/users/{id}", web::delete().to(delete_user)),
    )
    .route("/audit-logs", web::get().to(list_audit_logs));
}
