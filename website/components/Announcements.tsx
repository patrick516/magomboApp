"use client";

import { useEffect, useState } from "react";
import { fetchJson } from "@/lib/api";
import { CalendarDays, Megaphone } from "lucide-react";

interface Announcement {
  id: string;
  title: string;
  body: string;
  eventDate: string | null;
  createdAt: string;
}

function formatDate(value: string) {
  try {
    return new Date(value).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default function Announcements() {
  const [items, setItems] = useState<Announcement[] | null>(null);

  useEffect(() => {
    fetchJson<Announcement[]>("/announcements").then((data) =>
      setItems(data ?? []),
    );
  }, []);

  if (!items || items.length === 0) return null;

  return (
    <section id="news" className="bg-white py-16">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-10 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-[#C9A24B]">
            Stay Informed
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold text-[#1B2A4A] sm:text-4xl">
            Current Issues &amp; News
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, 6).map((a) => (
            <article
              key={a.id}
              className="group rounded-2xl border border-[#1B2A4A]/10 bg-[#F8F9FC] p-6 transition-shadow hover:shadow-lg"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#1B2A4A] text-[#C9A24B]">
                <Megaphone size={18} />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1B2A4A]">
                {a.title}
              </h3>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#546E7A]">
                {a.body}
              </p>
              <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-[#1B2A4A]/60">
                <CalendarDays size={13} />
                {a.eventDate
                  ? `Event: ${formatDate(a.eventDate)}`
                  : formatDate(a.createdAt)}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
