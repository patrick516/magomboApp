import { apiClient } from "./client";
import type { ApiResponse, SiteBanner, Announcement } from "../types";

// ---- Homepage banners (website reads the public list) ----

export async function getActiveBanners() {
  const res = await apiClient.get<ApiResponse<SiteBanner[]>>(
    "/website/banners",
  );
  return res.data.data;
}

export async function getAllBanners() {
  const res = await apiClient.get<ApiResponse<SiteBanner[]>>(
    "/website/banners/all",
  );
  return res.data.data;
}

export async function createBanner(data: {
  imageUrl: string;
  title?: string;
  subtitle?: string;
}) {
  const res = await apiClient.post<ApiResponse<SiteBanner>>(
    "/website/banners",
    data,
  );
  return res.data.data;
}

export async function uploadBannerImage(file: File) {
  const form = new FormData();
  form.append("image", file);
  const res = await apiClient.post<ApiResponse<{ url: string }>>(
    "/website/banners/upload",
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return res.data.data.url;
}

export async function updateBanner(
  id: string,
  data: Partial<
    Pick<SiteBanner, "imageUrl" | "title" | "subtitle" | "sortOrder" | "active">
  >,
) {
  const res = await apiClient.put<ApiResponse<SiteBanner>>(
    `/website/banners/${id}`,
    data,
  );
  return res.data.data;
}

export async function deleteBanner(id: string) {
  const res = await apiClient.delete<ApiResponse<null>>(
    `/website/banners/${id}`,
  );
  return res.data.data;
}

// ---- Current issues / announcements ----

export async function getAnnouncements() {
  const res = await apiClient.get<ApiResponse<Announcement[]>>("/announcements");
  return res.data.data;
}

export async function createAnnouncement(data: {
  title: string;
  body: string;
  eventDate?: string;
}) {
  const res = await apiClient.post<ApiResponse<Announcement>>(
    "/announcements",
    data,
  );
  return res.data.data;
}

export async function deleteAnnouncement(id: string) {
  const res = await apiClient.delete<ApiResponse<null>>(
    `/announcements/${id}`,
  );
  return res.data.data;
}
