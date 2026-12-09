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
  folder_id: string | null;
  folder_name: string | null;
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
export const listDocuments = (search = "", category = "", folder = "") =>
  api
    .get<DocumentItem[]>("/documents", { params: { search, category, folder } })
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

// ---------- Admin: roles & manajemen user (superadmin) ----------
export interface RoleItem {
  id: string;
  name: string;
  description: string | null;
  user_count: number;
  is_builtin: boolean;
  created_at: string;
}

export const listRoles = () => api.get<RoleItem[]>("/admin/roles").then((r) => r.data);

export const createRole = (name: string, description: string) =>
  api.post<RoleItem>("/admin/roles", { name, description }).then((r) => r.data);

export const updateRole = (id: string, name: string, description: string) =>
  api.put<RoleItem>(`/admin/roles/${id}`, { name, description }).then((r) => r.data);

export const deleteRole = (id: string) => api.delete(`/admin/roles/${id}`);

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  roles: RoleItem[];
  created_at: string;
}

export const listUsers = () => api.get<AdminUser[]>("/admin/users").then((r) => r.data);

export const createUser = (name: string, email: string, password: string, roleIds: string[]) =>
  api
    .post<AdminUser>("/admin/users", { name, email, password, role_ids: roleIds })
    .then((r) => r.data);

export const updateUser = (id: string, name: string, email: string, roleIds: string[]) =>
  api
    .put<AdminUser>(`/admin/users/${id}`, { name, email, role_ids: roleIds })
    .then((r) => r.data);

export const setUserRole = (id: string, role: string) =>
  api.put<AdminUser>(`/admin/users/${id}/role`, { role }).then((r) => r.data);

export const deleteUser = (id: string) => api.delete(`/admin/users/${id}`);

// ---------- Log audit (superadmin) ----------
// ---------- Folder/direktori dokumen ----------

export interface FolderItem {
  id: string;
  name: string;
  parent_id: string | null;
  path: string;
  quota_gb: number | null;
  file_count: number;
  total_bytes: number;
  roles: RoleItem[];
  created_at: string;
}

export interface FolderContents {
  folder: FolderItem;
  subfolders: FolderItem[];
  documents: DocumentItem[];
}

export const listFolders = () =>
  api.get<FolderItem[]>("/folders").then((r) => r.data);

export const createFolder = (payload: {
  name: string;
  parent_id: string | null;
  quota_gb: number | null;
  role_ids: string[];
}) => api.post<FolderItem>("/folders", payload).then((r) => r.data);

export const updateFolder = (
  id: string,
  payload: {
    name: string;
    parent_id: string | null;
    quota_gb: number | null;
    role_ids: string[];
  },
) => api.put<FolderItem>(`/folders/${id}`, payload).then((r) => r.data);

export const deleteFolder = (id: string) =>
  api.delete(`/folders/${id}`).then(() => undefined);

export const getFolderContents = (id: string) =>
  api.get<FolderContents>(`/folders/${id}/contents`).then((r) => r.data);

// ---------- Audit logs ----------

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

// ---------- Dashboard admin (ArsipKu) ----------
export interface ActivityRow {
  file_name: string;
  user_name: string;
  entity_type: string;
  size_bytes: number | null;
  created_at: string;
}

export interface ChartPoint {
  label: string;
  value: number;
}

export interface AdminDashboardData {
  uploads_today: number;
  total_files: number;
  last_upload: ActivityRow | null;
  deleted_this_week: number;
  deleted_total: number;
  last_delete: ActivityRow | null;
  chart_harian: ChartPoint[];
  chart_bulanan: ChartPoint[];
  chart_tahunan: ChartPoint[];
  top_uploaders: { name: string; uploads: number }[];
  top_uploaders_scope: string;
  extensions: { ext: string; count: number }[];
  storage: { used_bytes: number; disk_total_bytes: number; disk_free_bytes: number };
  recent_uploads: ActivityRow[];
  recent_deletes: ActivityRow[];
}

export const getAdminDashboard = () =>
  api.get<AdminDashboardData>("/admin/dashboard").then((r) => r.data);

export interface AdminSettingsData {
  max_upload_mb: number;
  chunk_size_mb: number;
  document_extensions: string[];
  image_extensions: string[];
  storage: { used_bytes: number; disk_total_bytes: number; disk_free_bytes: number };
  total_users: number;
}

export const getAdminSettings = () =>
  api.get<AdminSettingsData>("/admin/settings").then((r) => r.data);

// ---------- Pengaturan: profil, kuota, kebijakan, ekstensi ----------

export interface AuthUserData {
  id: string;
  name: string;
  email: string;
  role: string;
}

export const updateProfile = (payload: {
  name: string;
  email: string;
  current_password?: string;
  new_password?: string;
}) => api.put<AuthUserData>("/auth/profile", payload).then((r) => r.data);

export interface DivisionQuota {
  folder_id: string;
  name: string;
  path: string;
  used_bytes: number;
  file_count: number;
  quota_gb: number | null;
}

export interface StorageSettingsData {
  disk_total_bytes: number;
  disk_free_bytes: number;
  disk_used_bytes: number;
  max_alloc_bytes: number;
  allocated_bytes: number;
  divisions: DivisionQuota[];
  max_file_mb: number;
  capacity_warn_percent: number;
  trash_retention_days: number;
}

export const getStorageSettings = () =>
  api.get<StorageSettingsData>("/admin/storage").then((r) => r.data);

export const saveQuotas = (quotas: { folder_id: string; quota_gb: number | null }[]) =>
  api.put("/admin/storage/quotas", { quotas }).then((r) => r.data);

export const savePolicy = (payload: {
  max_file_mb: number;
  capacity_warn_percent: number;
  trash_retention_days: number;
}) => api.put("/admin/storage/policy", payload).then((r) => r.data);

export interface ExtensionsData {
  document: string[];
  image: string[];
}

export const getExtensions = () =>
  api.get<ExtensionsData>("/admin/extensions").then((r) => r.data);

export const saveExtensions = (payload: ExtensionsData) =>
  api.put<ExtensionsData>("/admin/extensions", payload).then((r) => r.data);

export const getAppConfig = () =>
  api.get<{ max_upload_mb: number }>("/config").then((r) => r.data);

// ---------- Sampah (trash / soft delete) ----------
export interface TrashItem {
  kind: "document" | "photo";
  id: string;
  user_id: string;
  owner_name: string | null;
  title: string;
  file_name: string;
  file_path: string;
  file_size: number;
  deleted_at: string | null;
}

export const listTrash = () => api.get<TrashItem[]>("/trash").then((r) => r.data);

export const restoreTrashItem = (kind: string, id: string) =>
  api.post(`/trash/${kind}/${id}/restore`);

export const purgeTrashItem = (kind: string, id: string) =>
  api.delete(`/trash/${kind}/${id}`);

// ---------- Helper tampilan ----------
export function formatNumber(n: number): string {
  return n.toLocaleString("id-ID");
}

/** "4 menit lalu", "2 jam lalu", "kemarin", dst. dari tanggal ISO server. */
export function timeAgoId(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const menit = Math.floor(diff / 60000);
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  const hari = Math.floor(jam / 24);
  if (hari === 1) return "kemarin";
  if (hari < 30) return `${hari} hari lalu`;
  return new Date(iso).toLocaleDateString("id-ID");
}

export function formatBytesBig(bytes: number): string {
  if (bytes <= 0) return "0 GB";
  const gb = bytes / 1024 / 1024 / 1024;
  if (gb >= 1000) return `${(gb / 1024).toLocaleString("id-ID", { maximumFractionDigits: 2 })} TB`;
  return `${gb.toLocaleString("id-ID", { maximumFractionDigits: gb < 10 ? 2 : 0 })} GB`;
}
