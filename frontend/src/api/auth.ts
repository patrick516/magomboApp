// src/api/auth.ts

import { apiClient } from "./client";
import type {
  ApiResponse,
  BootstrapStatus,
  InviteResult,
  LoginResponse,
  Admin,
} from "../types";

export async function login(email: string, password: string) {
  const res = await apiClient.post<ApiResponse<LoginResponse>>("/auth/login", {
    email,
    password,
  });
  return res.data.data;
}

// True while the database has zero portal accounts — the login page
// then routes to the one-time super-admin registration instead.
export async function bootstrapStatus() {
  const res = await apiClient.get<ApiResponse<BootstrapStatus>>(
    "/auth/bootstrap-status",
  );
  return res.data.data;
}

// One-time owner registration (server rejects it once any account exists).
export async function registerSuperAdmin(
  name: string,
  email: string,
  password: string,
) {
  const res = await apiClient.post<ApiResponse<LoginResponse>>("/auth/register", {
    name,
    email,
    password,
  });
  return res.data.data;
}

// First login with an invited temp password lands here.
export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  const res = await apiClient.post<ApiResponse<LoginResponse>>(
    "/auth/change-password",
    { currentPassword, newPassword },
  );
  return res.data.data;
}

// Super admin only.
export async function listAdmins() {
  const res = await apiClient.get<ApiResponse<Admin[]>>("/auth/admins");
  return res.data.data;
}

export async function inviteAdmin(name: string, email: string) {
  const res = await apiClient.post<ApiResponse<InviteResult>>("/auth/admins", {
    name,
    email,
  });
  return res.data.data;
}
