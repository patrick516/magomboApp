// src/api/streaming.ts
// Stream settings: self-hosted ingest/playback (in-app watching) plus the
// optional server-side Facebook relay. Keys always come back masked.

import { apiClient } from "./client";
import type { ApiResponse } from "../types";

export interface StreamingSettings {
  ingestServerUrl: string | null;
  ingestSource: "settings" | "legacy" | "env" | "none";
  ingestStreamKeyMasked: string | null;
  playbackUrl: string | null;
  playbackSource: "settings" | "env" | "none";
}

export interface RelaySettings {
  relayUrl: string | null;
  relayStreamKeyMasked: string | null;
  enabled: boolean;
}

export async function getStreamingSettings() {
  const res = await apiClient.get<ApiResponse<StreamingSettings>>(
    "/live-sessions/settings/streaming",
  );
  return res.data.data;
}

// Empty string clears a value so the server env default takes over.
// Omitting ingestStreamKey keeps the saved key untouched.
export async function updateStreamingSettings(input: {
  ingestServerUrl: string;
  ingestStreamKey?: string;
  playbackUrl: string;
}) {
  const res = await apiClient.put<ApiResponse<StreamingSettings>>(
    "/live-sessions/settings/streaming",
    input,
  );
  return res.data.data;
}

export async function getRelaySettings() {
  const res = await apiClient.get<ApiResponse<RelaySettings>>(
    "/live-sessions/settings/relay",
  );
  return res.data.data;
}

// Empty relayUrl disables the relay. Omitting relayStreamKey keeps the
// saved key untouched.
export async function updateRelaySettings(input: {
  relayUrl: string;
  relayStreamKey?: string;
}) {
  const res = await apiClient.put<ApiResponse<RelaySettings>>(
    "/live-sessions/settings/relay",
    input,
  );
  return res.data.data;
}
