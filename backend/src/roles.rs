//! Helper tabel roles & pivot user_roles.
//!
//! `user_roles` adalah sumber kebenaran penugasan role; kolom `users.role`
//! dipertahankan sebagai role utama (prioritas tertinggi) agar JWT dan
//! pemeriksaan izin yang sudah ada tetap bekerja.

use sqlx::MySqlPool;

use crate::{
    errors::AppResult,
    models::{Role, ROLE_ADMIN, ROLE_SUPERADMIN, ROLE_USER},
};

/// Tiga role bawaan sistem — tidak boleh dihapus/diubah namanya.
pub fn is_builtin_role(name: &str) -> bool {
    matches!(name, ROLE_SUPERADMIN | ROLE_ADMIN | ROLE_USER)
}

fn role_priority(name: &str) -> i32 {
    match name {
        ROLE_SUPERADMIN => 3,
        ROLE_ADMIN => 2,
        ROLE_USER => 1,
        _ => 0,
    }
}

/// Role utama dari daftar nama role: prioritas tertinggi menang.
pub fn primary_role(names: &[String]) -> String {
    let mut sorted: Vec<&String> = names.iter().collect();
    sorted.sort_by_key(|n| -role_priority(n));
    sorted
        .first()
        .map(|s| s.to_string())
        .unwrap_or_else(|| ROLE_USER.to_string())
}

pub async fn role_id_by_name(pool: &MySqlPool, name: &str) -> AppResult<Option<String>> {
    let id: Option<String> = sqlx::query_scalar("SELECT id FROM roles WHERE name = ?")
        .bind(name)
        .fetch_optional(pool)
        .await?;
    Ok(id)
}

pub async fn list_all_roles(pool: &MySqlPool) -> AppResult<Vec<Role>> {
    let roles: Vec<Role> = sqlx::query_as(
        "SELECT r.*, CAST(COUNT(ur.user_id) AS SIGNED) AS user_count \
         FROM roles r LEFT JOIN user_roles ur ON ur.role_id = r.id \
         GROUP BY r.id ORDER BY r.name ASC",
    )
    .fetch_all(pool)
    .await?;
    Ok(roles)
}

pub async fn roles_of_user(pool: &MySqlPool, user_id: &str) -> AppResult<Vec<Role>> {
    let roles: Vec<Role> = sqlx::query_as(
        "SELECT r.*, CAST(COUNT(ur2.user_id) AS SIGNED) AS user_count \
         FROM roles r \
         JOIN user_roles ur ON ur.role_id = r.id AND ur.user_id = ? \
         LEFT JOIN user_roles ur2 ON ur2.role_id = r.id \
         GROUP BY r.id ORDER BY r.name ASC",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await?;
    Ok(roles)
}

/// Tambahkan satu role (berdasarkan nama) ke user, tanpa menghapus role lain.
pub async fn assign_role(pool: &MySqlPool, user_id: &str, role_name: &str) -> AppResult<()> {
    if let Some(role_id) = role_id_by_name(pool, role_name).await? {
        sqlx::query("INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)")
            .bind(user_id)
            .bind(&role_id)
            .execute(pool)
            .await?;
    }
    Ok(())
}

/// Sinkronkan users.role (role utama) dari isi user_roles.
pub async fn sync_primary_role(pool: &MySqlPool, user_id: &str) -> AppResult<String> {
    let names: Vec<String> = sqlx::query_scalar(
        "SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await?;
    let primary = primary_role(&names);
    sqlx::query("UPDATE users SET role = ? WHERE id = ?")
        .bind(&primary)
        .bind(user_id)
        .execute(pool)
        .await?;
    Ok(primary)
}

/// Ganti seluruh role user dengan daftar role_id baru, lalu sinkronkan role utama.
pub async fn set_user_roles(
    pool: &MySqlPool,
    user_id: &str,
    role_ids: &[String],
) -> AppResult<String> {
    sqlx::query("DELETE FROM user_roles WHERE user_id = ?")
        .bind(user_id)
        .execute(pool)
        .await?;
    for role_id in role_ids {
        sqlx::query("INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)")
            .bind(user_id)
            .bind(role_id)
            .execute(pool)
            .await?;
    }
    // User tidak boleh tanpa role: minimal role "user".
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_roles WHERE user_id = ?")
        .bind(user_id)
        .fetch_one(pool)
        .await?;
    if count == 0 {
        assign_role(pool, user_id, ROLE_USER).await?;
    }
    sync_primary_role(pool, user_id).await
}
