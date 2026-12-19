"use client";

import { useEffect, useState } from "react";
import { APP_DOWNLOAD_URL, FACEBOOK_URL, fetchJson } from "@/lib/api";

interface Banner {
  id: string;
  imageUrl: string;
  title: string | null;
  subtitle: string | null;
}

interface Slide {
  key: string;
  image?: string;
  title: string;
  subtitle: string;
  gradient: string;
}

// Shown until real banners are added in the portal (and if none exist).
const WELCOME_SLIDES: Slide[] = [
  {
    key: "w1",
    title: "Welcome to Magombo Assemblies of God",
    subtitle: "New Jerusalem Temple — a place of worship, word and wonder",
    gradient: "linear-gradient(135deg, #0F1D36 0%, #1B2A4A 55%, #243B63 100%)",
  },
  {
    key: "w2",
    title: "You Are Welcome Here",
    subtitle: "Join us for Sunday services, prayer and fellowship",
    gradient: "linear-gradient(135deg, #1B2A4A 0%, #2A3F66 50%, #1B2A4A 100%)",
  },
  {
    key: "w3",
    title: "Take the Church With You",
    subtitle: "Sermons, giving, prayer requests and live services in the app",
    gradient: "linear-gradient(135deg, #1B2A4A 0%, #3D3325 60%, #C9A24B 160%)",
  },
];

export default function BannerCarousel() {
  const [banners, setBanners] = useState<Banner[] | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    fetchJson<Banner[]>("/website/banners").then((data) =>
      setBanners(data ?? []),
    );
  }, []);

  const slides: Slide[] =
    banners && banners.length > 0
      ? banners.map((b) => ({
          key: b.id,
          image: b.imageUrl,
          title: b.title || "Magombo Assemblies of God",
          subtitle: b.subtitle || "New Jerusalem Temple",
          gradient:
            "linear-gradient(135deg, #0F1D36 0%, #1B2A4A 55%, #243B63 100%)",
        }))
      : WELCOME_SLIDES;

  // Auto-flow: advance every 5 seconds
  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(
      () => setIndex((i) => (i + 1) % slides.length),
      5000,
    );
    return () => clearInterval(timer);
  }, [slides.length]);

  // If the banner list shrinks, keep the index in range
  useEffect(() => {
    if (index >= slides.length) setIndex(0);
  }, [slides.length, index]);

  return (
    <section className="relative h-[75vh] min-h-[460px] overflow-hidden">
      {slides.map((slide, i) => (
        <div
          key={slide.key}
          className="absolute inset-0 transition-opacity duration-1000 ease-in-out"
          style={{ opacity: i === index ? 1 : 0 }}
          aria-hidden={i !== index}
        >
          {slide.image ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slide.image}
                alt={slide.title}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0F1D36]/85 via-[#1B2A4A]/60 to-[#1B2A4A]/30" />
            </>
          ) : (
            <div
              className="absolute inset-0"
              style={{ background: slide.gradient }}
            />
          )}

          <div className="relative z-10 flex h-full items-center">
            <div className="mx-auto w-full max-w-6xl px-6">
              <div className="max-w-2xl">
                <p className="mb-3 text-sm font-semibold uppercase tracking-[0.3em] text-[#C9A24B]">
                  New Jerusalem Temple
                </p>
                <h1 className="font-display text-4xl font-bold leading-tight text-white sm:text-5xl lg:text-6xl">
                  {slide.title}
                </h1>
                <p className="mt-4 max-w-xl text-lg text-white/80">
                  {slide.subtitle}
                </p>
                <div className="mt-8 flex flex-wrap gap-4">
                  <a
                    href={APP_DOWNLOAD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-[#C9A24B] px-8 py-3.5 text-sm font-semibold text-[#1B2A4A] shadow-lg transition-transform hover:scale-105 hover:bg-[#d9b465]"
                  >
                    Download the App
                  </a>
                  <a
                    href={FACEBOOK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-white/40 px-8 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    Follow on Facebook
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}

      {/* Flow indicators */}
      <div className="absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 gap-2">
        {slides.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-label={`Go to slide ${i + 1}`}
            onClick={() => setIndex(i)}
            className={`h-2 rounded-full transition-all ${
              i === index ? "w-8 bg-[#C9A24B]" : "w-2 bg-white/50 hover:bg-white/80"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
