use actix_web::{web, HttpResponse};
use sqlx::MySqlPool;
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::{create_token, hash_password, verify_password, AuthUser},
    config::Config,
    errors::{AppError, AppResult},
    models::{AuthResponse, LoginRequest, RegisterRequest, User, UserResponse},
};

pub async fn health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({ "status": "ok" }))
}

pub async fn register(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    body: web::Json<RegisterRequest>,
) -> AppResult<HttpResponse> {
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;

    let existing: Option<User> =
        sqlx::query_as("SELECT * FROM users WHERE email = ?")
            .bind(&body.email)
            .fetch_optional(pool.as_ref())
            .await?;
    if existing.is_some() {
        return Err(AppError::Conflict("Email sudah terdaftar".into()));
    }

    // Role: user pertama yang mendaftar menjadi superadmin; email yang
    // tercantum di SUPERADMIN_EMAILS juga otomatis menjadi superadmin.
    let total_users: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool.as_ref())
        .await?;
    let role = if total_users == 0
        || config
            .superadmin_emails
            .contains(&body.email.to_lowercase())
    {
        crate::models::ROLE_SUPERADMIN.to_string()
    } else {
        crate::models::ROLE_USER.to_string()
    };

    let user = User {
        id: Uuid::new_v4().to_string(),
        name: body.name.clone(),
        email: body.email.clone(),
        password_hash: hash_password(&body.password)?,
        role,
        created_at: chrono::Utc::now().naive_utc(),
        updated_at: chrono::Utc::now().naive_utc(),
    };

    sqlx::query("INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)")
        .bind(&user.id)
        .bind(&user.name)
        .bind(&user.email)
        .bind(&user.password_hash)
        .bind(&user.role)
        .execute(pool.as_ref())
        .await?;

    // Catat juga di pivot user_roles (sumber kebenaran penugasan role).
    let _ = crate::roles::assign_role(pool.as_ref(), &user.id, &user.role).await;

    let token = create_token(&config, &user.id, &user.email, &user.role)?;
    Ok(HttpResponse::Created().json(AuthResponse {
        token,
        user: UserResponse::from(&user),
    }))
}

pub async fn login(
    pool: web::Data<MySqlPool>,
    config: web::Data<Config>,
    body: web::Json<LoginRequest>,
) -> AppResult<HttpResponse> {
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;

    let user: Option<User> = sqlx::query_as("SELECT * FROM users WHERE email = ?")
        .bind(&body.email)
        .fetch_optional(pool.as_ref())
        .await?;

    let mut user = match user {
        Some(u) if verify_password(&body.password, &u.password_hash) => u,
        // Pesan disamakan untuk email tidak ditemukan & password salah.
        _ => return Err(AppError::Unauthorized("Email atau password salah".into())),
    };

    // Promosi otomatis untuk email di SUPERADMIN_EMAILS (mis. akun lama
    // yang dibuat sebelum fitur role ada).
    if user.role != crate::models::ROLE_SUPERADMIN
        && config.superadmin_emails.contains(&user.email.to_lowercase())
    {
        sqlx::query("UPDATE users SET role = ? WHERE id = ?")
            .bind(crate::models::ROLE_SUPERADMIN)
            .bind(&user.id)
            .execute(pool.as_ref())
            .await?;
        let _ = crate::roles::assign_role(
            pool.as_ref(),
            &user.id,
            crate::models::ROLE_SUPERADMIN,
        )
        .await;
        user.role = crate::models::ROLE_SUPERADMIN.to_string();
    }

    let token = create_token(&config, &user.id, &user.email, &user.role)?;
    Ok(HttpResponse::Ok().json(AuthResponse {
        token,
        user: UserResponse::from(&user),
    }))
}

pub async fn me(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
) -> AppResult<HttpResponse> {
    let user: User = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(&auth.id)
        .fetch_optional(pool.as_ref())
        .await?
        .ok_or_else(|| AppError::NotFound("User tidak ditemukan".into()))?;
    Ok(HttpResponse::Ok().json(UserResponse::from(&user)))
}

#[derive(Debug, serde::Deserialize, Validate)]
pub struct UpdateProfileRequest {
    #[validate(length(min = 1, message = "Nama wajib diisi"))]
    pub name: String,
    #[validate(email(message = "Format email tidak valid"))]
    pub email: String,
    pub current_password: Option<String>,
    pub new_password: Option<String>,
}

/// PUT /api/auth/profile — user mengubah profilnya sendiri (nama, email,
/// dan opsional kata sandi dengan verifikasi sandi lama).
pub async fn update_profile(
    pool: web::Data<MySqlPool>,
    auth: AuthUser,
    body: web::Json<UpdateProfileRequest>,
) -> AppResult<HttpResponse> {
    body.validate()
        .map_err(|e| AppError::BadRequest(e.to_string()))?;
    let user: User = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(&auth.id)
        .fetch_optional(pool.as_ref())
        .await?
        .ok_or_else(|| AppError::NotFound("User tidak ditemukan".into()))?;

    let email = body.email.trim().to_lowercase();
    let taken: Option<String> = sqlx::query_scalar("SELECT id FROM users WHERE email = ? AND id <> ?")
        .bind(&email)
        .bind(&auth.id)
        .fetch_optional(pool.as_ref())
        .await?;
    if taken.is_some() {
        return Err(AppError::Conflict("Email sudah dipakai user lain".into()));
    }

    // Ganti sandi hanya bila new_password diisi, dan wajib verifikasi sandi lama.
    let new_hash = match body.new_password.as_deref().filter(|p| !p.is_empty()) {
        Some(new_pw) => {
            if new_pw.len() < 8 {
                return Err(AppError::BadRequest(
                    "Kata sandi baru minimal 8 karakter".into(),
                ));
            }
            let current = body.current_password.as_deref().unwrap_or("");
            if !verify_password(current, &user.password_hash) {
                return Err(AppError::BadRequest(
                    "Kata sandi saat ini salah".into(),
                ));
            }
            Some(hash_password(new_pw)?)
        }
        None => None,
    };

    match &new_hash {
        Some(hash) => {
            sqlx::query("UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?")
                .bind(body.name.trim())
                .bind(&email)
                .bind(hash)
                .bind(&auth.id)
                .execute(pool.as_ref())
                .await?;
        }
        None => {
            sqlx::query("UPDATE users SET name = ?, email = ? WHERE id = ?")
                .bind(body.name.trim())
                .bind(&email)
                .bind(&auth.id)
                .execute(pool.as_ref())
                .await?;
        }
    }

    let updated: User = sqlx::query_as("SELECT * FROM users WHERE id = ?")
        .bind(&auth.id)
        .fetch_one(pool.as_ref())
        .await?;
    Ok(HttpResponse::Ok().json(UserResponse::from(&updated)))
}

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/health", web::get().to(health))
        .service(
            web::scope("/auth")
                .route("/register", web::post().to(register))
                .route("/login", web::post().to(login))
                .route("/me", web::get().to(me))
                .route("/profile", web::put().to(update_profile)),
        );
}
