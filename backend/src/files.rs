/// Validasi tipe file & kategorisasi berdasarkan ekstensi.
///
/// Daftar ekstensi mengikuti kebutuhan: dokumen teks/kantor, gambar,
/// arsip & data, serta media (audio/video).

pub const DOCUMENT_EXTENSIONS: &[&str] = &[
    // Dokumen teks & kantor
    "pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "txt", "rtf", "md", "odt",
    "ods", "odp",
    // Gambar (termasuk hasil scan)
    "jpg", "jpeg", "png", "tif", "tiff", "bmp", "gif", "webp",
    // Arsip & data
    "zip", "rar", "7z", "json", "xml", "html",
    // Media
    "mp3", "wav", "mp4", "mov", "avi",
];

pub const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "tif", "tiff", "bmp", "gif", "webp"];

pub fn extension_of(file_name: &str) -> String {
    std::path::Path::new(file_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
}

pub fn is_allowed_document(file_name: &str) -> bool {
    DOCUMENT_EXTENSIONS.contains(&extension_of(file_name).as_str())
}

pub fn is_allowed_image(file_name: &str) -> bool {
    IMAGE_EXTENSIONS.contains(&extension_of(file_name).as_str())
}

/// Kategori file untuk filter & ikon di frontend.
pub fn category_of(file_name: &str) -> &'static str {
    match extension_of(file_name).as_str() {
        "pdf" | "doc" | "docx" | "xls" | "xlsx" | "csv" | "ppt" | "pptx" | "txt" | "rtf"
        | "md" | "odt" | "ods" | "odp" => "document",
        "jpg" | "jpeg" | "png" | "tif" | "tiff" | "bmp" | "gif" | "webp" => "image",
        "zip" | "rar" | "7z" => "archive",
        "json" | "xml" | "html" => "data",
        "mp3" | "wav" => "audio",
        "mp4" | "mov" | "avi" => "video",
        _ => "other",
    }
}
