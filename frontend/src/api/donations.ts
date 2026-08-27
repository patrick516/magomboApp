import { apiClient } from "./client";
import type { ApiResponse, Donation, DonationStatus } from "../types";

export async function getDonations() {
  const res = await apiClient.get<ApiResponse<Donation[]>>("/donations");
  return res.data.data;
}

export async function updateDonationStatus(id: string, status: DonationStatus) {
  const res = await apiClient.patch<ApiResponse<Donation>>(
    `/donations/${id}/status`,
    { status },
  );
  return res.data.data;
}

export interface MalipoBalance {
  account_number: string;
  account_name: string;
  currency: string;
  cleared_balance: number;
  as_of: string;
}

// The REAL balance sitting in the Malipo account right now — separate
// from our own DB's "Donations Received" total, which is just a sum of
// SUCCESS rows we recorded ourselves.
export async function getMalipoBalance() {
  const res = await apiClient.get<ApiResponse<MalipoBalance>>(
    "/donations/malipo-balance",
  );
  return res.data.data;
}
