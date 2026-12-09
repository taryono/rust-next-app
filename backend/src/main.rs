mod auth;
mod config;
mod content;
mod crud;
mod errors;
mod handlers;
mod models;

use actix_cors::Cors;
use actix_web::{web, App, HttpServer};
use sqlx::mysql::MySqlPoolOptions;

use config::Config;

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

    // Folder untuk file yang diunggah user (dokumen & foto)
    std::fs::create_dir_all(crud::UPLOAD_DIR).expect("Gagal membuat folder uploads");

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
                    .configure(crud::routes),
            )
            // File unggahan disajikan statis di /uploads/*
            .service(actix_files::Files::new("/uploads", crud::UPLOAD_DIR))
    })
    .bind(bind)?
    .run()
    .await
}
