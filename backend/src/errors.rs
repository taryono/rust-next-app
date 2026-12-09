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
    Internal(String),
}

#[derive(Serialize)]
struct ErrorBody {
    error: String,
}

impl Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AppError::BadRequest(m)
            | AppError::Unauthorized(m)
            | AppError::Forbidden(m)
            | AppError::NotFound(m)
            | AppError::Conflict(m)
            | AppError::Internal(m) => write!(f, "{m}"),
        }
    }
}

impl std::error::Error for AppError {}

impl ResponseError for AppError {
    fn error_response(&self) -> HttpResponse {
        let (status, msg) = match self {
            AppError::BadRequest(m) => (actix_web::http::StatusCode::BAD_REQUEST, m.clone()),
            AppError::Unauthorized(m) => (actix_web::http::StatusCode::UNAUTHORIZED, m.clone()),
            AppError::Forbidden(m) => (actix_web::http::StatusCode::FORBIDDEN, m.clone()),
            AppError::NotFound(m) => (actix_web::http::StatusCode::NOT_FOUND, m.clone()),
            AppError::Conflict(m) => (actix_web::http::StatusCode::CONFLICT, m.clone()),
            AppError::Internal(m) => {
                log::error!("internal error: {m}");
                (
                    actix_web::http::StatusCode::INTERNAL_SERVER_ERROR,
                    "Terjadi kesalahan pada server".to_string(),
                )
            }
        };
        HttpResponse::build(status).json(ErrorBody { error: msg })
    }
}

impl From<sqlx::Error> for AppError {
    fn from(e: sqlx::Error) -> Self {
        AppError::Internal(e.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;
