-- Tabel roles & pivot user_roles (satu user bisa punya banyak role).
-- Kolom users.role dipertahankan sebagai "role utama" (prioritas tertinggi)
-- dan disinkronkan dari user_roles setiap kali role berubah.

CREATE TABLE IF NOT EXISTS roles (
    id CHAR(36) NOT NULL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE IF NOT EXISTS user_roles (
    user_id CHAR(36) NOT NULL,
    role_id CHAR(36) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id),
    INDEX idx_user_roles_role (role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT IGNORE INTO roles (id, name, description) VALUES
    (UUID(), 'superadmin', 'Akses penuh: mengelola user, role, dan log audit'),
    (UUID(), 'admin', 'Melihat konten semua user (read-only) dan dashboard admin'),
    (UUID(), 'user', 'User biasa: hanya mengakses data miliknya sendiri');

-- Backfill: role lama di users.role menjadi baris pivot.
INSERT IGNORE INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u JOIN roles r ON r.name = u.role;
