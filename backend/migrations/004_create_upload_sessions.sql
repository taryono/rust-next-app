CREATE TABLE IF NOT EXISTS upload_sessions (
    id CHAR(36) NOT NULL PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    kind VARCHAR(20) NOT NULL DEFAULT 'document',
    album_id CHAR(36) NULL,
    file_name VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL,
    title VARCHAR(255) NULL,
    description TEXT NULL,
    chunks_received INT NOT NULL DEFAULT 0,
    received_bytes BIGINT NOT NULL DEFAULT 0,
    temp_path VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_upload_user (user_id),
    CONSTRAINT fk_upload_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
