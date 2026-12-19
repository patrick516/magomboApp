import Link from "next/link";
import BannerCarousel from "@/components/BannerCarousel";
import Announcements from "@/components/Announcements";
import {
  APP_DOWNLOAD_URL,
  FACEBOOK_URL,
  API_URL,
} from "@/lib/api";
import {
  Smartphone,
  BookOpen,
  HeartHandshake,
  Radio,
  Facebook,
  MapPin,
  Clock,
  Download,
} from "lucide-react";

const FEATURES = [
  {
    icon: BookOpen,
    title: "Sermons On Demand",
    text: "Listen to past sermons and teachings anywhere, with every part and series neatly organised.",
  },
  {
    icon: Radio,
    title: "Live Services",
    text: "Can't make it in person? Watch the service live from your phone the moment it starts.",
  },
  {
    icon: HeartHandshake,
    title: "Give & Pray",
    text: "Give your tithe and offering securely and send prayer requests to the church family.",
  },
];

async function getStats() {
  // Best-effort — the page still renders beautifully if the API is offline.
  try {
    const res = await fetch(`${API_URL}/analytics/overview`, {
      cache: "no-store",
    }).catch(() => null);
    if (!res || !res.ok) return null;
    const json = await res.json();
    return json.success ? json.data : null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const stats = await getStats();

  return (
    <div className="min-h-screen bg-white font-sans text-[#263238]">
      {/* ---------------- Navbar ---------------- */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#1B2A4A]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C9A24B] font-display font-bold text-[#1B2A4A]">
              M
            </span>
            <span className="hidden font-display font-semibold text-white sm:block">
              Magombo Assemblies of God
            </span>
          </Link>
          <nav className="flex items-center gap-6 text-sm font-medium text-white/80">
            <a href="#about" className="hover:text-white">
              About
            </a>
            <a href="#news" className="hover:text-white">
              News
            </a>
            <a
              href={FACEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="hover:text-white"
            >
              <Facebook size={18} />
            </a>
            <a
              href={APP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-[#C9A24B] px-5 py-2 text-[#1B2A4A] transition-transform hover:scale-105"
            >
              Get the App
            </a>
          </nav>
        </div>
      </header>

      {/* ---------------- Hero banner (flows automatically) ---------------- */}
      <BannerCarousel />

      {/* ---------------- About ---------------- */}
      <section id="about" className="bg-white py-16">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.25em] text-[#C9A24B]">
              Who We Are
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-[#1B2A4A] sm:text-4xl">
              A Family Rooted in Faith
            </h2>
            <p className="mt-4 leading-relaxed text-[#546E7A]">
              Magombo Assemblies of God — New Jerusalem Temple is a
              Bible-believing church where everyone is welcome. Through
              worship, the Word and fellowship we grow together and serve our
              community with love.
            </p>
            <p className="mt-3 leading-relaxed text-[#546E7A]">
              Whether you are visiting for the first time or have walked with
              us for years, there is a place for you here.
            </p>
            <div className="mt-6 flex flex-wrap gap-4 text-sm text-[#1B2A4A]">
              <span className="flex items-center gap-2 rounded-lg bg-[#F8F9FC] px-4 py-2.5">
                <MapPin size={15} className="text-[#C9A24B]" /> New Jerusalem
                Temple
              </span>
              <span className="flex items-center gap-2 rounded-lg bg-[#F8F9FC] px-4 py-2.5">
                <Clock size={15} className="text-[#C9A24B]" /> Sundays —
                Worship Service
              </span>
            </div>
          </div>

          {/* Feature cards */}
          <div className="grid gap-4">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="flex gap-4 rounded-2xl border border-[#1B2A4A]/10 p-5 transition-shadow hover:shadow-md"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1B2A4A] text-[#C9A24B]">
                  <f.icon size={20} />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-[#1B2A4A]">
                    {f.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#546E7A]">
                    {f.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Current issues ---------------- */}
      <Announcements />

      {/* ---------------- App download ---------------- */}
      <section className="relative overflow-hidden bg-[#1B2A4A] py-16 text-center">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, #C9A24B 0%, transparent 45%), radial-gradient(circle at 80% 80%, #C9A24B 0%, transparent 45%)",
          }}
        />
        <div className="relative mx-auto max-w-3xl px-6">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C9A24B] text-[#1B2A4A]">
            <Smartphone size={26} />
          </div>
          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
            The Church in Your Pocket
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/75">
            Download the Magombo app to stream live services, listen to
            sermons, give securely and send prayer requests — anytime,
            anywhere.
          </p>
          <a
            href={APP_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#C9A24B] px-10 py-4 font-semibold text-[#1B2A4A] shadow-xl transition-transform hover:scale-105"
          >
            <Download size={18} /> Download the App
          </a>
          {stats?.sermons?.total != null && (
            <p className="mt-4 text-sm text-white/50">
              {stats.sermons.total} sermon
              {stats.sermons.total === 1 ? "" : "s"} and counting
            </p>
          )}
        </div>
      </section>

      {/* ---------------- Footer ---------------- */}
      <footer className="bg-[#0F1D36] py-10 text-white/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-6 sm:flex-row sm:justify-between">
          <div className="text-center sm:text-left">
            <p className="font-display font-semibold text-white">
              Magombo Assemblies of God
            </p>
            <p className="text-sm">New Jerusalem Temple</p>
          </div>
          <div className="flex items-center gap-4">
            <a
              href={FACEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-sm hover:text-white"
            >
              <Facebook size={16} /> Facebook
            </a>
            <a
              href={APP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-white/30 px-5 py-2 text-sm hover:bg-white/10"
            >
              Download App
            </a>
          </div>
        </div>
        <p className="mt-8 text-center text-xs text-white/40">
          © {new Date().getFullYear()} Magombo Assemblies of God. All rights
          reserved.
        </p>
      </footer>
    </div>
  );
}
