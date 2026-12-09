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

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/health", web::get().to(health))
        .service(
            web::scope("/auth")
                .route("/register", web::post().to(register))
                .route("/login", web::post().to(login))
                .route("/me", web::get().to(me)),
        );
}
