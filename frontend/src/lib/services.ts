import api from "./api";

export interface DocumentItem {
  id: string;
  user_id: string;
  owner_name: string | null;
  title: string;
  description: string | null;
  file_name: string;
  file_path: string;
  file_type: string;
  category: string;
  file_size: number;
  created_at: string;
  updated_at: string;
}

export interface Album {
  id: string;
  user_id: string;
  owner_name: string | null;
  name: string;
  description: string | null;
  photo_count: number;
  created_at: string;
  updated_at: string;
}

export interface Photo {
  id: string;
  album_id: string;
  album_name?: string;
  user_id: string;
  owner_name: string | null;
  title: string;
  file_name: string;
  file_path: string;
  file_size: number;
  created_at: string;
  updated_at: string;
}

/** Ekstensi yang diterima untuk unggahan dokumen (sinkron dengan backend). */
export const DOCUMENT_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.rtf,.md,.odt,.ods,.odp,.jpg,.jpeg,.png,.tif,.tiff,.bmp,.gif,.webp,.zip,.rar,.7z,.json,.xml,.html,.mp3,.wav,.mp4,.mov,.avi";

export const IMAGE_ACCEPT = ".jpg,.jpeg,.png,.tif,.tiff,.bmp,.gif,.webp";

export const CATEGORIES: { value: string; label: string; icon: string }[] = [
  { value: "", label: "Semua", icon: "bi-grid" },
  { value: "document", label: "Dokumen", icon: "bi-file-earmark-text" },
  { value: "image", label: "Gambar", icon: "bi-file-image" },
  { value: "archive", label: "Arsip", icon: "bi-file-zip" },
  { value: "data", label: "Data", icon: "bi-file-code" },
  { value: "audio", label: "Audio", icon: "bi-file-music" },
  { value: "video", label: "Video", icon: "bi-file-play" },
];

export function categoryIcon(category: string): string {
  return CATEGORIES.find((c) => c.value === category)?.icon ?? "bi-file-earmark";
}

export interface Stats {
  documents: number;
  albums: number;
  photos: number;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function apiError(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const data = (error as { response?: { data?: { error?: string } } }).response?.data;
    if (data?.error) return data.error;
  }
  return "Gagal terhubung ke server";
}

// ---------- Stats ----------
export const getStats = () => api.get<Stats>("/stats").then((r) => r.data);

// ---------- Documents ----------
export const listDocuments = (search = "", category = "") =>
  api
    .get<DocumentItem[]>("/documents", { params: { search, category } })
    .then((r) => r.data);

export const createDocument = (form: FormData) =>
  api
    .post<DocumentItem>("/documents", form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);

export const updateDocument = (id: string, title: string, description: string) =>
  api.put<DocumentItem>(`/documents/${id}`, { title, description }).then((r) => r.data);

export const deleteDocument = (id: string) => api.delete(`/documents/${id}`);

// ---------- Albums ----------
export const listAlbums = () => api.get<Album[]>("/albums").then((r) => r.data);

export const getAlbum = (id: string) => api.get<Album>(`/albums/${id}`).then((r) => r.data);

export const createAlbum = (name: string, description: string) =>
  api.post<Album>("/albums", { name, description }).then((r) => r.data);

export const updateAlbum = (id: string, name: string, description: string) =>
  api.put<Album>(`/albums/${id}`, { name, description }).then((r) => r.data);

export const deleteAlbum = (id: string) => api.delete(`/albums/${id}`);

// ---------- Photos / Gallery ----------
export const listPhotos = (albumId: string) =>
  api.get<Photo[]>(`/albums/${albumId}/photos`).then((r) => r.data);

export const listAllPhotos = (albumId = "") =>
  api.get<Photo[]>("/photos", { params: { album_id: albumId } }).then((r) => r.data);

export const createPhoto = (albumId: string, form: FormData) =>
  api
    .post<Photo>(`/albums/${albumId}/photos`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);

export const updatePhoto = (id: string, title: string) =>
  api.put<Photo>(`/photos/${id}`, { title }).then((r) => r.data);

export const deletePhoto = (id: string) => api.delete(`/photos/${id}`);

// ---------- Admin: manajemen user (superadmin) ----------
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
}

export const listUsers = () => api.get<AdminUser[]>("/admin/users").then((r) => r.data);

export const setUserRole = (id: string, role: string) =>
  api.put<AdminUser>(`/admin/users/${id}/role`, { role }).then((r) => r.data);

export const deleteUser = (id: string) => api.delete(`/admin/users/${id}`);

// ---------- Log audit (superadmin) ----------
export interface AuditLog {
  id: string;
  user_id: string | null;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string;
  details: string | null;
  created_at: string;
}

export const listAuditLogs = (action = "", limit = 200) =>
  api
    .get<AuditLog[]>("/audit-logs", { params: { action, limit } })
    .then((r) => r.data);
