import { create } from "zustand";
import { persist } from "zustand/middleware";
import api from "@/lib/api";

export type Role = "superadmin" | "admin" | "user";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  created_at: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  register: (name: string, email: string, password: string) => Promise<boolean>;
  fetchMe: () => Promise<void>;
  logout: () => void;
  clearError: () => void;
}

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const data = (error as { response?: { data?: { error?: string } } }).response?.data;
    if (data?.error) return data.error;
  }
  return "Gagal terhubung ke server";
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isLoading: false,
      error: null,

      login: async (email, password) => {
        set({ isLoading: true, error: null });
        try {
          const { data } = await api.post<{ token: string; user: User }>("/auth/login", {
            email,
            password,
          });
          set({ user: data.user, token: data.token, isLoading: false });
          return true;
        } catch (e) {
          set({ isLoading: false, error: errorMessage(e) });
          return false;
        }
      },

      register: async (name, email, password) => {
        set({ isLoading: true, error: null });
        try {
          const { data } = await api.post<{ token: string; user: User }>("/auth/register", {
            name,
            email,
            password,
          });
          set({ user: data.user, token: data.token, isLoading: false });
          return true;
        } catch (e) {
          set({ isLoading: false, error: errorMessage(e) });
          return false;
        }
      },

      fetchMe: async () => {
        try {
          const { data } = await api.get<User>("/auth/me");
          set({ user: data });
        } catch {
          set({ user: null, token: null });
        }
      },

      logout: () => set({ user: null, token: null, error: null }),
      clearError: () => set({ error: null }),
    }),
    {
      name: "auth-storage", // tersimpan di localStorage
      partialize: (state) => ({ user: state.user, token: state.token }),
    }
  )
);
