import { apiClient } from "./client";
import type {
  ApiResponse,
  AnalyticsOverview,
  ActivityDay,
  RecentActivityItem,
  DeviceStats,
} from "../types";

export async function getOverview() {
  const res = await apiClient.get<ApiResponse<AnalyticsOverview>>(
    "/analytics/overview",
  );
  return res.data.data;
}

export async function getActivityOverTime(days = 30) {
  const res = await apiClient.get<ApiResponse<ActivityDay[]>>(
    "/analytics/activity",
    {
      params: { days },
    },
  );
  return res.data.data;
}

export async function getRecentActivity(limit = 10) {
  const res = await apiClient.get<ApiResponse<RecentActivityItem[]>>(
    "/analytics/recent",
    {
      params: { limit },
    },
  );
  return res.data.data;
}

export async function getDeviceStats(page = 1, limit = 20) {
  const res = await apiClient.get<ApiResponse<DeviceStats>>(
    "/analytics/devices",
    { params: { page, limit } },
  );
  return res.data.data;
}
