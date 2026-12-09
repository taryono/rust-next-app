use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use validator::Validate;

// ---------- Documents ----------

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Document {
    pub id: String,
    pub user_id: String,
    pub owner_name: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub file_name: String,
    pub file_path: String,
    pub file_type: String,
    pub category: String,
    pub folder_id: Option<String>,
    pub folder_name: Option<String>,
    pub file_size: i64,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
    pub deleted_at: Option<NaiveDateTime>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateDocumentRequest {
    #[validate(length(min = 1, message = "Judul wajib diisi"))]
    pub title: String,
    pub description: Option<String>,
}

// ---------- Albums ----------

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Album {
    pub id: String,
    pub user_id: String,
    pub owner_name: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub photo_count: i64,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
}

#[derive(Debug, Deserialize, Validate)]
pub struct AlbumRequest {
    #[validate(length(min = 1, message = "Nama album wajib diisi"))]
    pub name: String,
    pub description: Option<String>,
}

// ---------- Photos ----------

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Photo {
    pub id: String,
    pub album_id: String,
    pub user_id: String,
    pub owner_name: Option<String>,
    pub title: String,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
    pub deleted_at: Option<NaiveDateTime>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct PhotoWithAlbum {
    pub id: String,
    pub album_id: String,
    pub album_name: String,
    pub user_id: String,
    pub owner_name: Option<String>,
    pub title: String,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
    pub deleted_at: Option<NaiveDateTime>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdatePhotoRequest {
    pub title: String,
}

// ---------- Stats ----------

#[derive(Debug, Serialize)]
pub struct Stats {
    pub documents: i64,
    pub albums: i64,
    pub photos: i64,
}
