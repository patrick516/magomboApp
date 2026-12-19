import { useRef, useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Topbar } from "@/components/Layout/Topbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ImagePlus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Megaphone,
  ExternalLink,
  Upload,
  CalendarDays,
} from "lucide-react";
import {
  getAllBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  uploadBannerImage,
  getAnnouncements,
  createAnnouncement,
  deleteAnnouncement,
} from "@/api/website";
import { format, parseISO } from "date-fns";

export default function Website() {
  const queryClient = useQueryClient();

  // ---- banners ----
  const [bannerUrl, setBannerUrl] = useState("");
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerSubtitle, setBannerSubtitle] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFileName, setSelectedFileName] = useState("");

  const { data: banners = [], isLoading: bannersLoading } = useQuery({
    queryKey: ["website", "banners"],
    queryFn: getAllBanners,
  });

  const invalidateBanners = () =>
    queryClient.invalidateQueries({ queryKey: ["website", "banners"] });

  const uploadBanner = useMutation({
    mutationFn: uploadBannerImage,
    onSuccess: (url) => {
      setBannerUrl(url);
      setSelectedFileName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
  });

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      uploadBanner.reset();
      alert("Please choose an image file (JPG/PNG).");
      return;
    }
    setSelectedFileName(file.name);
    uploadBanner.mutate(file);
  }

  const addBanner = useMutation({
    mutationFn: () =>
      createBanner({
        imageUrl: bannerUrl.trim(),
        title: bannerTitle.trim() || undefined,
        subtitle: bannerSubtitle.trim() || undefined,
      }),
    onSuccess: () => {
      setBannerUrl("");
      setBannerTitle("");
      setBannerSubtitle("");
      invalidateBanners();
    },
  });

  const removeBanner = useMutation({
    mutationFn: deleteBanner,
    onSuccess: invalidateBanners,
  });

  const reorder = useMutation({
    mutationFn: async (index: number) => {
      const dir = index > 0 ? -1 : 1; // up button on index>0, down on index<last
      const other = index + dir;
      const a = banners[index];
      const b = banners[other];
      if (!a || !b) return;
      await updateBanner(a.id, { sortOrder: b.sortOrder });
      await updateBanner(b.id, { sortOrder: a.sortOrder });
    },
    onSuccess: invalidateBanners,
  });

  // ---- announcements (current issues) ----
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annDate, setAnnDate] = useState<Date | undefined>(undefined);
  const [dateOpen, setDateOpen] = useState(false);

  const { data: announcements = [], isLoading: annLoading } = useQuery({
    queryKey: ["website", "announcements"],
    queryFn: getAnnouncements,
  });

  const invalidateAnns = () =>
    queryClient.invalidateQueries({ queryKey: ["website", "announcements"] });

  const addAnnouncement = useMutation({
    mutationFn: () =>
      createAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        eventDate: annDate ? format(annDate, "yyyy-MM-dd") : undefined,
      }),
    onSuccess: () => {
      setAnnTitle("");
      setAnnBody("");
      setAnnDate(undefined);
      invalidateAnns();
    },
  });

  const removeAnnouncement = useMutation({
    mutationFn: deleteAnnouncement,
    onSuccess: invalidateAnns,
  });

  function submitBanner(e: FormEvent) {
    e.preventDefault();
    if (!bannerUrl.trim() || uploadBanner.isPending) return;
    addBanner.mutate();
  }

  function submitAnnouncement(e: FormEvent) {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    addAnnouncement.mutate();
  }

  return (
    <div>
      <Topbar title="Website" />
      <div className="p-8 space-y-6">
        <p className="text-sm text-muted-foreground -mt-2">
          Manage what visitors see on the church website — homepage banner
          images and current issues. Changes appear on the site immediately.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* ---------- Banners ---------- */}
          <Card className="rounded-xl">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ImagePlus size={18} className="text-primary" />
                <h2 className="font-semibold">Homepage Banners</h2>
                <Badge variant="secondary" className="ml-auto">
                  {banners.length} image{banners.length === 1 ? "" : "s"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Images rotate automatically on the website homepage. Upload a
                photo from your device, or paste a direct image link.
              </p>

              <div className="rounded-lg border border-dashed p-3 space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={uploadBanner.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={15} className="mr-2" />
                  {uploadBanner.isPending
                    ? "Uploading…"
                    : selectedFileName
                      ? selectedFileName
                      : "Upload image from device"}
                </Button>
                {uploadBanner.isError && (
                  <p className="text-sm text-destructive">
                    Upload failed — {(uploadBanner.error as Error).message}
                  </p>
                )}
              </div>

              <form onSubmit={submitBanner} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="banner-url">Image URL</Label>
                  <Input
                    id="banner-url"
                    placeholder="https://…/church-photo.jpg"
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Uploading a file fills this in automatically.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="banner-title">
                    Caption <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="banner-title"
                    placeholder="e.g. A Sunday of Reigning Through the Death of Christ"
                    value={bannerTitle}
                    onChange={(e) => setBannerTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="banner-subtitle">
                    Service details{" "}
                    <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="banner-subtitle"
                    placeholder="e.g. 9 Aug 2026 · 8AM–11AM · Nakulemga Compound"
                    value={bannerSubtitle}
                    onChange={(e) => setBannerSubtitle(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Second line shown under the caption on the website.
                  </p>
                </div>
                <Button
                  type="submit"
                  disabled={addBanner.isPending || !bannerUrl.trim()}
                  className="w-full"
                >
                  {addBanner.isPending ? "Adding…" : "Add Banner"}
                </Button>
                {addBanner.isError && (
                  <p className="text-sm text-destructive">
                    {(addBanner.error as Error).message}
                  </p>
                )}
              </form>

              <div className="space-y-2 pt-2 border-t">
                {bannersLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : banners.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    No banners yet — the website shows its built-in welcome
                    slides until you add images.
                  </p>
                ) : (
                  banners.map((b, i) => (
                    <div
                      key={b.id}
                      className="flex items-center gap-3 rounded-lg border p-2"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={b.imageUrl}
                        alt={b.title || "banner"}
                        className="h-12 w-20 rounded object-cover bg-muted shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">
                          {b.title || "Untitled banner"}
                        </p>
                        {b.subtitle && (
                          <p className="text-xs text-muted-foreground truncate">
                            {b.subtitle}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground truncate">
                          {b.imageUrl}
                        </p>
                      </div>
                      <div className="flex flex-col">
                        <button
                          type="button"
                          disabled={i === 0 || reorder.isPending}
                          onClick={() => reorder.mutate(i)}
                          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          aria-label="Move up"
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={
                            i === banners.length - 1 || reorder.isPending
                          }
                          onClick={() => reorder.mutate(i)}
                          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          aria-label="Move down"
                        >
                          <ChevronDown size={14} />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={removeBanner.isPending}
                        onClick={() => removeBanner.mutate(b.id)}
                        className="p-2 text-muted-foreground hover:text-destructive"
                        aria-label="Delete banner"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* ---------- Current issues ---------- */}
          <Card className="rounded-xl">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Megaphone size={18} className="text-accent" />
                <h2 className="font-semibold">Current Issues</h2>
                <Badge variant="secondary" className="ml-auto">
                  {announcements.length} posted
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Notices shown on the website homepage — events, deadlines,
                news. Edit anytime.
              </p>

              <form onSubmit={submitAnnouncement} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ann-title">Title</Label>
                  <Input
                    id="ann-title"
                    placeholder="e.g. Christmas Eve Service"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ann-body">Message</Label>
                  <textarea
                    id="ann-body"
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                    required
                    rows={3}
                    placeholder="What should visitors know?"
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>
                    Event date{" "}
                    <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Popover open={dateOpen} onOpenChange={setDateOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-start text-left font-normal"
                      >
                        <CalendarDays size={15} className="mr-2 opacity-50" />
                        {annDate ? (
                          format(annDate, "dd MMM yyyy")
                        ) : (
                          <span className="text-muted-foreground">
                            Pick a date
                          </span>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={annDate}
                        onSelect={(day) => {
                          setAnnDate(day);
                          setDateOpen(false);
                        }}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <Button
                  type="submit"
                  disabled={
                    addAnnouncement.isPending ||
                    !annTitle.trim() ||
                    !annBody.trim()
                  }
                  className="w-full"
                >
                  {addAnnouncement.isPending ? "Posting…" : "Post Issue"}
                </Button>
                {addAnnouncement.isError && (
                  <p className="text-sm text-destructive">
                    {(addAnnouncement.error as Error).message}
                  </p>
                )}
              </form>

              <div className="space-y-2 pt-2 border-t">
                {annLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : announcements.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    Nothing posted yet.
                  </p>
                ) : (
                  announcements.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-start gap-3 rounded-lg border p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{a.title}</p>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {a.body}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {a.eventDate
                            ? `Event: ${format(parseISO(a.eventDate), "dd MMM yyyy")}`
                            : `Posted ${format(parseISO(a.createdAt), "dd MMM yyyy")}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={removeAnnouncement.isPending}
                        onClick={() => removeAnnouncement.mutate(a.id)}
                        className="p-2 text-muted-foreground hover:text-destructive"
                        aria-label="Delete announcement"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <a
          href="http://localhost:3000"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
        >
          Preview the website <ExternalLink size={14} />
        </a>
      </div>
    </div>
  );
}
