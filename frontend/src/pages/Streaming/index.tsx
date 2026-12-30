// src/pages/Streaming/index.tsx
// Streaming settings: the self-hosted ingest + playback that power in-app
// watching (works with zero configuration via server defaults), plus the
// optional server-side Facebook relay.

import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Radio, Save, Facebook, XCircle } from "lucide-react";
import {
  getStreamingSettings,
  updateStreamingSettings,
  getRelaySettings,
  updateRelaySettings,
} from "@/api/streaming";

function sourceBadge(source: string, kind: "ingest" | "playback") {
  if (source === "settings") {
    return <Badge className="bg-green-100 text-green-700">Saved</Badge>;
  }
  if (source === "env") {
    return (
      <Badge className="bg-sky-100 text-sky-700">Using server default</Badge>
    );
  }
  if (source === "legacy") {
    return <Badge className="bg-muted text-muted-foreground">Legacy setting</Badge>;
  }
  return (
    <Badge className="bg-amber-100 text-amber-700">
      {kind === "ingest" ? "Not configured" : "No playback URL"}
    </Badge>
  );
}

export default function Streaming() {
  const queryClient = useQueryClient();

  const streamingQuery = useQuery({
    queryKey: ["streaming"],
    queryFn: getStreamingSettings,
  });
  const relayQuery = useQuery({
    queryKey: ["streaming", "relay"],
    queryFn: getRelaySettings,
  });

  const streaming = streamingQuery.data;
  const relay = relayQuery.data;

  // Draft state: null = "not edited yet, show what the server has".
  // Derived during render instead of syncing through an effect.
  const [ingestUrlDraft, setIngestUrlDraft] = useState<string | null>(null);
  const [ingestKey, setIngestKey] = useState("");
  const [playbackDraft, setPlaybackDraft] = useState<string | null>(null);
  const [relayUrlDraft, setRelayUrlDraft] = useState<string | null>(null);
  const [relayKey, setRelayKey] = useState("");

  const ingestUrl = ingestUrlDraft ?? streaming?.ingestServerUrl ?? "";
  const playbackUrl = playbackDraft ?? streaming?.playbackUrl ?? "";
  const relayUrl = relayUrlDraft ?? relay?.relayUrl ?? "";

  const saveStreaming = useMutation({
    mutationFn: updateStreamingSettings,
    onSuccess: (data) => {
      setIngestUrlDraft(null);
      setPlaybackDraft(null);
      setIngestKey("");
      queryClient.setQueryData(["streaming"], data);
      queryClient.invalidateQueries({ queryKey: ["streaming"], exact: true });
    },
  });

  const saveRelay = useMutation({
    mutationFn: updateRelaySettings,
    onSuccess: (data) => {
      setRelayUrlDraft(null);
      setRelayKey("");
      queryClient.setQueryData(["streaming", "relay"], data);
      queryClient.invalidateQueries({ queryKey: ["streaming", "relay"] });
    },
  });

  function handleStreamingSubmit(e: FormEvent) {
    e.preventDefault();
    saveStreaming.mutate({
      ingestServerUrl: ingestUrl.trim(),
      // Only send the key when the admin typed one: re-saving the URL or
      // playback address alone never wipes the stored key.
      ...(ingestKey.trim() ? { ingestStreamKey: ingestKey.trim() } : {}),
      playbackUrl: playbackUrl.trim(),
    });
  }

  function handleRelaySubmit(e: FormEvent) {
    e.preventDefault();
    saveRelay.mutate({
      relayUrl: relayUrl.trim(),
      ...(relayKey.trim() ? { relayStreamKey: relayKey.trim() } : {}),
    });
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">Streaming</h1>
        <p className="text-sm text-muted-foreground">
          Members watch live services inside the app — Facebook is never
          required for that.
        </p>
      </div>

      {/* ---- in-app watching ---- */}
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Radio size={18} className="text-accent" />
            <h2 className="text-lg font-semibold">Watch inside the app</h2>
            {streaming && sourceBadge(streaming.ingestSource, "ingest")}
          </div>
          <p className="text-sm text-muted-foreground">
            Where the pastor's phone pushes the stream, and the address
            members' phones pull it from. The server ships with working
            defaults — leave these empty to keep using them.
          </p>

          {streamingQuery.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <form onSubmit={handleStreamingSubmit} className="space-y-4">
              {saveStreaming.isError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Could not save the stream settings. Try again.
                </div>
              )}
              {saveStreaming.isSuccess && (
                <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
                  Stream settings saved.
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="ingest-url">Ingest server URL</Label>
                <Input
                  id="ingest-url"
                  value={ingestUrl}
                  onChange={(e) => setIngestUrlDraft(e.target.value)}
                  placeholder="rtmp://63.186.175.123:1935/live"
                />
                <p className="text-xs text-muted-foreground">
                  Where the phone pushes video (RTMP). Clear to use the
                  server default.
                </p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ingest-key">Ingest stream key</Label>
                <Input
                  id="ingest-key"
                  type="password"
                  value={ingestKey}
                  onChange={(e) => setIngestKey(e.target.value)}
                  placeholder={
                    streaming?.ingestStreamKeyMasked
                      ? `Saved: ${streaming.ingestStreamKeyMasked}`
                      : "Empty for the built-in media server"
                  }
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  Leave empty for the built-in media server. Changing the
                  URL without retyping the key keeps the saved key.
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Label htmlFor="playback-url">Playback URL</Label>
                  {streaming && sourceBadge(streaming.playbackSource, "playback")}
                </div>
                <Input
                  id="playback-url"
                  value={playbackUrl}
                  onChange={(e) => setPlaybackDraft(e.target.value)}
                  placeholder="http://63.186.175.123:8888/live/index.m3u8"
                />
                <p className="text-xs text-muted-foreground">
                  HLS address members' phones play. Clear to use the server
                  default.
                </p>
              </div>
              <Button
                type="submit"
                disabled={saveStreaming.isPending}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <Save size={16} className="mr-2" />
                {saveStreaming.isPending ? "Saving..." : "Save stream settings"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* ---- Facebook relay ---- */}
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Facebook size={18} className="text-accent" />
            <h2 className="text-lg font-semibold">Facebook relay</h2>
            {relay &&
              (relay.enabled ? (
                <Badge className="bg-green-100 text-green-700">On</Badge>
              ) : (
                <Badge className="bg-muted text-muted-foreground">Off</Badge>
              ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Optional. When configured, the server copies the live stream to
            your Facebook Page automatically the moment the pastor goes
            live — no extra steps on the phone. Leave empty to disable:
            members still watch inside the app either way.
          </p>
          <p className="text-xs text-muted-foreground">
            Note: Facebook only allows Pages that are at least 60 days old
            with 100+ followers to go live through the API.
          </p>

          {relayQuery.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : (
            <form onSubmit={handleRelaySubmit} className="space-y-4">
              {saveRelay.isError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Could not save the relay settings. Try again.
                </div>
              )}
              {saveRelay.isSuccess && (
                <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
                  Relay settings saved.
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="relay-url">Relay server URL</Label>
                <Input
                  id="relay-url"
                  value={relayUrl}
                  onChange={(e) => setRelayUrlDraft(e.target.value)}
                  placeholder="rtmps://live-api-s.facebook.com:443/rtmp/"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="relay-key">Relay stream key</Label>
                <Input
                  id="relay-key"
                  type="password"
                  value={relayKey}
                  onChange={(e) => setRelayKey(e.target.value)}
                  placeholder={
                    relay?.relayStreamKeyMasked
                      ? `Saved: ${relay.relayStreamKeyMasked}`
                      : "Facebook stream key"
                  }
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  Clearing the URL turns the relay off completely.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  disabled={saveRelay.isPending}
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                >
                  <Save size={16} className="mr-2" />
                  {saveRelay.isPending ? "Saving..." : "Save relay settings"}
                </Button>
                {relay?.enabled && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saveRelay.isPending}
                    onClick={() => saveRelay.mutate({ relayUrl: "" })}
                  >
                    <XCircle size={16} className="mr-2" />
                    Turn off relay
                  </Button>
                )}
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
