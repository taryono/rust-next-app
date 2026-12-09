mod admin;
mod audit;
mod auth;
mod config;
mod content;
mod crud;
mod errors;
mod files;
mod folders;
mod handlers;
mod models;
mod roles;
mod settings;
mod trash;
mod uploads;

use actix_cors::Cors;
use actix_web::{web, App, HttpServer};
use sqlx::mysql::MySqlPoolOptions;

use config::Config;

async fn add_column_if_missing(
    pool: &sqlx::MySqlPool,
    table: &str,
    column: &str,
    alter_sql: &str,
) {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM information_schema.COLUMNS \
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
    )
    .bind(table)
    .bind(column)
    .fetch_one(pool)
    .await
    .unwrap_or(1);
    if count == 0 {
        sqlx::raw_sql(alter_sql)
            .execute(pool)
            .await
            .unwrap_or_else(|e| panic!("Gagal menambah kolom {table}.{column}: {e}"));
    }
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenvy::dotenv().ok();
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    let config = Config::from_env();
    let bind = (config.host.clone(), config.port);
    let frontend_url = config.frontend_url.clone();

    let pool = MySqlPoolOptions::new()
        .max_connections(10)
        .connect(&config.database_url)
        .await
        .expect("Gagal konek ke MySQL — pastikan DATABASE_URL benar dan MySQL berjalan");

    // Migrasi sederhana: jalankan file SQL di folder migrations/
    sqlx::raw_sql(include_str!("../migrations/001_create_users.sql"))
        .execute(&pool)
        .await
        .expect("Gagal menjalankan migrasi users");
    sqlx::raw_sql(include_str!("../migrations/002_create_content.sql"))
        .execute(&pool)
        .await
        .expect("Gagal menjalankan migrasi documents/albums/photos");
    sqlx::raw_sql(include_str!("../migrations/003_create_audit_logs.sql"))
        .execute(&pool)
        .await
        .expect("Gagal menjalankan migrasi audit_logs");
    sqlx::raw_sql(include_str!("../migrations/004_create_upload_sessions.sql"))
        .execute(&pool)
        .await
        .expect("Gagal menjalankan migrasi upload_sessions");
    sqlx::raw_sql(include_str!("../migrations/005_create_roles.sql"))
        .execute(&pool)
        .await
        .expect("Gagal menjalankan migrasi roles");
    sqlx::raw_sql(include_str!("../migrations/006_create_folders.sql"))
        .execute(&pool)
        .await
        .expect("Gagal menjalankan migrasi folders");
    sqlx::raw_sql(include_str!("../migrations/007_create_app_settings.sql"))
        .execute(&pool)
        .await
        .expect("Gagal menjalankan migrasi app_settings");

    // Kolom tambahan (idempoten — dicek dulu lewat information_schema)
    add_column_if_missing(
        &pool,
        "users",
        "role",
        "ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user'",
    )
    .await;
    add_column_if_missing(
        &pool,
        "documents",
        "category",
        "ALTER TABLE documents ADD COLUMN category VARCHAR(30) NOT NULL DEFAULT 'document'",
    )
    .await;
    // Soft delete (sampah / trash) untuk pemulihan file
    add_column_if_missing(
        &pool,
        "documents",
        "deleted_at",
        "ALTER TABLE documents ADD COLUMN deleted_at DATETIME NULL",
    )
    .await;
    add_column_if_missing(
        &pool,
        "photos",
        "deleted_at",
        "ALTER TABLE photos ADD COLUMN deleted_at DATETIME NULL",
    )
    .await;
    // Folder tujuan dokumen (direktori) + folder pada sesi upload chunked
    add_column_if_missing(
        &pool,
        "documents",
        "folder_id",
        "ALTER TABLE documents ADD COLUMN folder_id CHAR(36) NULL",
    )
    .await;
    add_column_if_missing(
        &pool,
        "upload_sessions",
        "folder_id",
        "ALTER TABLE upload_sessions ADD COLUMN folder_id CHAR(36) NULL",
    )
    .await;

    // Promosikan email di SUPERADMIN_EMAILS menjadi superadmin saat startup.
    for email in &config.superadmin_emails {
        let _ = sqlx::query("UPDATE users SET role = 'superadmin' WHERE email = ?")
            .bind(email)
            .execute(&pool)
            .await;
    }

    // Folder untuk file yang diunggah user (dokumen & foto) + folder sementara chunk
    std::fs::create_dir_all(crud::UPLOAD_DIR).expect("Gagal membuat folder uploads");
    std::fs::create_dir_all("uploads/.tmp").expect("Gagal membuat folder uploads/.tmp");

    log::info!("Server berjalan di http://{}:{}", bind.0, bind.1);

    let config_data = web::Data::new(config);
    let pool_data = web::Data::new(pool);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_url)
            .allowed_methods(vec!["GET", "POST", "PUT", "PATCH", "DELETE"])
            .allowed_headers(vec![
                actix_web::http::header::AUTHORIZATION,
                actix_web::http::header::CONTENT_TYPE,
            ])
            .max_age(3600);

        App::new()
            .wrap(cors)
            .wrap(actix_web::middleware::Logger::default())
            .app_data(config_data.clone())
            .app_data(pool_data.clone())
            .service(
                web::scope("/api")
                    .configure(handlers::routes)
                    .configure(crud::routes)
                    .configure(folders::routes)
                    .configure(settings::routes)
                    .configure(admin::routes)
                    .configure(uploads::routes)
                    .configure(trash::routes),
            )
            // File unggahan disajikan statis di /uploads/*
            // Paksa inline: tanpa ini actix-files menyajikan PDF sebagai
            // attachment sehingga browser langsung mengunduh (dialog simpan
            // file muncul) saat halaman mencoba mem-preview-nya.
            .service(
                actix_files::Files::new("/uploads", crud::UPLOAD_DIR)
                    .mime_override(|_| actix_web::http::header::DispositionType::Inline),
            )
    })
    .bind(bind)?
    .run()
    .await
}
