use actix_web::{HttpResponse, ResponseError};
use serde::Serialize;
use std::fmt::Display;

#[derive(Debug)]
pub enum AppError {
    BadRequest(String),
    Unauthorized(String),
    Forbidden(String),
    NotFound(String),
    Conflict(String),
    /// File yang diunggah melebihi kapasitas maksimal (HTTP 413).
    PayloadTooLarge(String),
    /// Ekstensi file tidak termasuk daftar yang diizinkan (HTTP 400).
    UnsupportedFileType(String),
    Internal(String),
}

#[derive(Serialize)]
struct ErrorBody {
    error: String,
    /// Kode error terstruktur agar frontend bisa menangani per jenis error.
    code: String,
}

impl Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AppError::BadRequest(m)
            | AppError::Unauthorized(m)
            | AppError::Forbidden(m)
            | AppError::NotFound(m)
            | AppError::Conflict(m)
            | AppError::PayloadTooLarge(m)
            | AppError::UnsupportedFileType(m)
            | AppError::Internal(m) => write!(f, "{m}"),
        }
    }
}

impl std::error::Error for AppError {}

impl ResponseError for AppError {
    fn error_response(&self) -> HttpResponse {
        let (status, msg, code) = match self {
            AppError::BadRequest(m) => (
                actix_web::http::StatusCode::BAD_REQUEST,
                m.clone(),
                "bad_request",
            ),
            AppError::Unauthorized(m) => (
                actix_web::http::StatusCode::UNAUTHORIZED,
                m.clone(),
                "unauthorized",
            ),
            AppError::Forbidden(m) => (
                actix_web::http::StatusCode::FORBIDDEN,
                m.clone(),
                "forbidden",
            ),
            AppError::NotFound(m) => (
                actix_web::http::StatusCode::NOT_FOUND,
                m.clone(),
                "not_found",
            ),
            AppError::Conflict(m) => (
                actix_web::http::StatusCode::CONFLICT,
                m.clone(),
                "conflict",
            ),
            AppError::PayloadTooLarge(m) => (
                actix_web::http::StatusCode::PAYLOAD_TOO_LARGE,
                m.clone(),
                "file_too_large",
            ),
            AppError::UnsupportedFileType(m) => (
                actix_web::http::StatusCode::BAD_REQUEST,
                m.clone(),
                "unsupported_file_type",
            ),
            AppError::Internal(m) => {
                log::error!("internal error: {m}");
                (
                    actix_web::http::StatusCode::INTERNAL_SERVER_ERROR,
                    "Terjadi kesalahan pada server".to_string(),
                    "internal_error",
                )
            }
        };
        HttpResponse::build(status).json(ErrorBody {
            error: msg,
            code: code.to_string(),
        })
    }
}

impl From<sqlx::Error> for AppError {
    fn from(e: sqlx::Error) -> Self {
        AppError::Internal(e.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;
