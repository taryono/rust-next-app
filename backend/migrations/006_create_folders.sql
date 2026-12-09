-- Folder/direktori dokumen: hierarki (parent_id), kuota, dan izin akses per role.
-- Kolom documents.folder_id & upload_sessions.folder_id ditambahkan terpisah
-- lewat add_column_if_missing di main.rs (pola yang sama seperti kolom lain).

CREATE TABLE IF NOT EXISTS folders (
    id CHAR(36) NOT NULL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    parent_id CHAR(36) NULL,
    owner_id CHAR(36) NOT NULL,
    quota_gb BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_folders_parent (parent_id),
    INDEX idx_folders_owner (owner_id),
    CONSTRAINT fk_folders_parent FOREIGN KEY (parent_id) REFERENCES folders (id) ON DELETE CASCADE,
    CONSTRAINT fk_folders_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE IF NOT EXISTS folder_roles (
    folder_id CHAR(36) NOT NULL,
    role_id CHAR(36) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (folder_id, role_id),
    INDEX idx_folder_roles_role (role_id),
    CONSTRAINT fk_folder_roles_folder FOREIGN KEY (folder_id) REFERENCES folders (id) ON DELETE CASCADE,
    CONSTRAINT fk_folder_roles_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
