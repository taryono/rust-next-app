-- Pengaturan aplikasi yang bisa diubah dari UI (halaman Pengaturan admin):
-- batas ukuran file, daftar ekstensi, ambang peringatan kapasitas, retensi sampah.
CREATE TABLE IF NOT EXISTS app_settings (
    setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
