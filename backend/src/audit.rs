use chrono::NaiveDateTime;
use serde::Serialize;
use sqlx::{FromRow, MySqlPool};
use uuid::Uuid;

use crate::auth::AuthUser;

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct AuditLog {
    pub id: String,
    pub user_id: Option<String>,
    pub user_email: String,
    pub action: String,
    pub entity_type: String,
    pub entity_id: Option<String>,
    pub entity_name: String,
    pub details: Option<String>,
    pub created_at: NaiveDateTime,
}

/// Tulis satu baris log audit. Kegagalan menulis log tidak menggagalkan
/// operasi utama — cukup dicatat ke log server.
pub async fn log_action(
    pool: &MySqlPool,
    user: &AuthUser,
    action: &str,
    entity_type: &str,
    entity_id: Option<&str>,
    entity_name: &str,
    details: Option<String>,
) {
    let result = sqlx::query(
        "INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, entity_name, details) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(Uuid::new_v4().to_string())
    .bind(&user.id)
    .bind(&user.email)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id)
    .bind(entity_name)
    .bind(details)
    .execute(pool)
    .await;
    if let Err(e) = result {
        log::error!("gagal menulis audit log ({action} {entity_type}): {e}");
    }
}
