import { apiClient } from "./client";
import type { ApiResponse, SmallGroup } from "../types";

export interface SmallGroupInput {
  name: string;
  description?: string;
  meetingDay?: string;
  meetingTime?: string;
  location?: string;
  leaderName?: string;
  isExclusive?: boolean;
}

export async function getSmallGroups() {
  const res = await apiClient.get<ApiResponse<SmallGroup[]>>("/small-groups");
  return res.data.data;
}

export async function createSmallGroup(data: SmallGroupInput) {
  const res = await apiClient.post<ApiResponse<SmallGroup>>(
    "/small-groups",
    data,
  );
  return res.data.data;
}

export async function updateSmallGroup(
  id: string,
  data: Partial<SmallGroupInput>,
) {
  const res = await apiClient.patch<ApiResponse<SmallGroup>>(
    `/small-groups/${id}`,
    data,
  );
  return res.data.data;
}

export async function deleteSmallGroup(id: string) {
  const res = await apiClient.delete<ApiResponse<null>>(
    `/small-groups/${id}`,
  );
  return res.data.data;
}
