import { apiClient } from "./client";
import type { ApiResponse, Donation, DonationStatus } from "../types";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedDonations {
  donations: Donation[];
  meta: PaginationMeta;
}

export async function getDonations(
  page = 1,
  limit = 20,
): Promise<PaginatedDonations> {
  const res = await apiClient.get<
    ApiResponse<Donation[]> & { meta: PaginationMeta }
  >("/donations", { params: { page, limit } });
  return { donations: res.data.data, meta: res.data.meta };
}

export async function updateDonationStatus(id: string, status: DonationStatus) {
  const res = await apiClient.patch<ApiResponse<Donation>>(
    `/donations/${id}/status`,
    { status },
  );
  return res.data.data;
}

export interface MalipoAccountBalance {
  account_number: string;
  account_name: string;
  currency: string;
  cleared_balance: number;
  as_of: string;
}

export interface MalipoBalances {
  collection: MalipoAccountBalance;
  disbursement: MalipoAccountBalance;
}

// Real balances sitting in Malipo right now — separate from our own DB's
// "Donations Received" total, which is just a sum of SUCCESS rows we
// recorded ourselves. Collection = where new donations land. Disbursement
// = where withdrawn funds sit after being moved out.
export async function getMalipoBalance(): Promise<MalipoBalances> {
  const res = await apiClient.get<ApiResponse<MalipoBalances>>(
    "/donations/malipo-balance",
  );
  return res.data.data;
}
