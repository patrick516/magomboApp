import { useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Topbar } from "@/components/Layout/Topbar";
import { StatsCard } from "@/components/common/StatsCard/index";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  PaginationEllipsis,
} from "@/components/ui/pagination";
import { Smartphone, Activity, UserCheck, CalendarPlus } from "lucide-react";
import { getDeviceStats } from "@/api/analytics";
import { format, parseISO } from "date-fns";

const PAGE_SIZE = 5;

function pageNumbers(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...wanted]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b);
  const out: (number | "ellipsis")[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev > 1) out.push("ellipsis");
    out.push(p);
    prev = p;
  }
  return out;
}

export default function AppUsers() {
  const [page, setPage] = useState(1);

  const { data: stats, isLoading } = useQuery({
    queryKey: ["analytics", "devices", page],
    queryFn: () => getDeviceStats(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  const showSkeleton = isLoading && !stats;
  const pg = stats?.pagination;
  const from = pg ? (pg.page - 1) * pg.limit + 1 : 0;
  const to = pg ? Math.min(pg.page * pg.limit, pg.total) : 0;

  return (
    <div>
      <Topbar title="App Users" />
      <div className="p-8 space-y-6">
        {showSkeleton ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
        ) : stats ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatsCard
                label="Total Installs"
                value={stats.totals.devices}
                icon={Smartphone}
                accentColor="text-primary"
              />
              <StatsCard
                label="Active Today"
                value={stats.totals.activeToday}
                icon={Activity}
                accentColor="text-green-600"
              />
              <StatsCard
                label="Active Last 7 Days"
                value={stats.totals.active7d}
                icon={Activity}
                accentColor="text-blue-600"
              />
              <StatsCard
                label="New This Week"
                value={stats.totals.new7d}
                icon={CalendarPlus}
                accentColor="text-accent"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="rounded-xl">
                <CardContent className="p-6">
                  <p className="text-sm text-muted-foreground">
                    Approved Preachers
                  </p>
                  <p className="text-3xl font-bold mt-1">
                    {stats.preachers.approved}
                    <span className="text-base font-normal text-muted-foreground">
                      {" "}
                      of {stats.preachers.total} registered
                    </span>
                  </p>
                </CardContent>
              </Card>
              <Card className="rounded-xl">
                <CardContent className="p-6">
                  <p className="text-sm text-muted-foreground">
                    Active Last 30 Days
                  </p>
                  <p className="text-3xl font-bold mt-1">
                    {stats.totals.active30d}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card className="rounded-xl">
              <CardContent className="p-0">
                <div className="px-6 py-4 border-b">
                  <h2 className="font-semibold">Devices (last active first)</h2>
                  <p className="text-sm text-muted-foreground">
                    Members are recorded automatically when they open the app —
                    no registration needed.
                  </p>
                </div>
                {stats.recent.length === 0 ? (
                  <p className="p-6 text-sm text-muted-foreground">
                    No devices seen yet.
                  </p>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-muted-foreground border-b">
                            <th className="px-6 py-3 font-medium">Device</th>
                            <th className="px-6 py-3 font-medium">Type</th>
                            <th className="px-6 py-3 font-medium">
                              First Seen
                            </th>
                            <th className="px-6 py-3 font-medium">
                              Last Active
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.recent.map((d) => (
                            <tr
                              key={d.deviceId}
                              className="border-b last:border-0"
                            >
                              <td className="px-6 py-3 font-mono text-xs max-w-[280px] truncate">
                                {d.deviceId}
                              </td>
                              <td className="px-6 py-3">
                                {d.preacher ? (
                                  <Badge className="bg-primary text-white">
                                    <UserCheck size={12} className="mr-1" />
                                    {d.preacher.name}
                                  </Badge>
                                ) : (
                                  <Badge variant="secondary">Member</Badge>
                                )}
                              </td>
                              <td className="px-6 py-3 text-muted-foreground">
                                {format(parseISO(d.firstSeen), "dd MMM yyyy")}
                              </td>
                              <td className="px-6 py-3 text-muted-foreground">
                                {format(
                                  parseISO(d.lastSeen),
                                  "dd MMM yyyy HH:mm",
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {pg && pg.total > pg.limit && (
                      <div className="flex items-center justify-between px-6 py-4 border-t">
                        <p className="text-sm text-muted-foreground">
                          Showing {from}–{to} of {pg.total} devices
                        </p>
                        <Pagination>
                          <PaginationContent>
                            <PaginationItem>
                              <PaginationPrevious
                                href="#"
                                aria-disabled={pg.page <= 1}
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (pg.page > 1) setPage(pg.page - 1);
                                }}
                                className={
                                  pg.page <= 1
                                    ? "pointer-events-none opacity-50"
                                    : ""
                                }
                              />
                            </PaginationItem>
                            {pageNumbers(pg.page, pg.totalPages).map(
                              (p, i) =>
                                p === "ellipsis" ? (
                                  <PaginationItem key={`e-${i}`}>
                                    <PaginationEllipsis />
                                  </PaginationItem>
                                ) : (
                                  <PaginationItem key={p}>
                                    <PaginationLink
                                      href="#"
                                      isActive={p === pg.page}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        setPage(p);
                                      }}
                                    >
                                      {p}
                                    </PaginationLink>
                                  </PaginationItem>
                                ),
                            )}
                            <PaginationItem>
                              <PaginationNext
                                href="#"
                                aria-disabled={pg.page >= pg.totalPages}
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (pg.page < pg.totalPages) setPage(pg.page + 1);
                                }}
                                className={
                                  pg.page >= pg.totalPages
                                    ? "pointer-events-none opacity-50"
                                    : ""
                                }
                              />
                            </PaginationItem>
                          </PaginationContent>
                        </Pagination>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Could not load stats.</p>
        )}
      </div>
    </div>
  );
}
