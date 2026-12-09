import api from "./api";

export interface DocumentItem {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  created_at: string;
  updated_at: string;
}

export interface Album {
  id: string;
  user_id: string;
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
  title: string;
  file_name: string;
  file_path: string;
  file_size: number;
  created_at: string;
  updated_at: string;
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
export const listDocuments = (search = "") =>
  api.get<DocumentItem[]>("/documents", { params: { search } }).then((r) => r.data);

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
