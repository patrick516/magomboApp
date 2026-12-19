export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

export const APP_DOWNLOAD_URL =
  "https://drive.proton.me/urls/KFNKWZK97W#2XHbgvCIOOBw";

export const FACEBOOK_URL = "https://www.facebook.com/MagomboNewJerusalem/";

export async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json();
    return json.success ? (json.data as T) : null;
  } catch {
    return null;
  }
}
