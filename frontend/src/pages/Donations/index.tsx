// src/pages/Donations/index.tsx

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Topbar } from "@/components/Layout/Topbar";
import { Card, CardContent } from "@/components/ui/card";
import { StatsCard } from "@/components/common/StatsCard/index";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  HandCoins,
  TrendingUp,
  XCircle,
  Hash,
  MoreVertical,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { getDonations, updateDonationStatus } from "@/api/donations";
import type { Donation, DonationStatus } from "@/types";

const statusStyles: Record<DonationStatus, string> = {
  PENDING: "bg-accent/15 text-accent border-accent/30",
  SUCCESS: "bg-success/15 text-success border-success/30",
  FAILED: "bg-destructive/15 text-destructive border-destructive/30",
};

const categoryLabels: Record<string, string> = {
  TITHE: "Tithe",
  OFFERING: "Offering",
  BUILDING_FUND: "Building Fund",
  MISSIONS: "Missions",
  THANKSGIVING: "Thanksgiving",
  OTHER: "Other",
};

function donorLabel(d: Donation): string {
  if (d.isAnonymous) return "Anonymous";
  const name = [d.donorFirstName, d.donorLastName].filter(Boolean).join(" ");
  return name || "—";
}

const PAGE_SIZE = 20;

export default function Donations() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading, error } = useQuery({
    queryKey: ["donations", page],
    queryFn: () => getDonations(page, PAGE_SIZE),
  });

  const donations = data?.donations ?? [];
  const meta = data?.meta;

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: DonationStatus }) =>
      updateDonationStatus(id, status),
    onSuccess: (updated) => {
      queryClient.setQueryData<typeof data>(["donations", page], (prev) =>
        prev
          ? {
              ...prev,
              donations: prev.donations.map((d) =>
                d.id === updated.id ? updated : d,
              ),
            }
          : prev,
      );
    },
  });

  // These stats reflect only the CURRENT PAGE, since pagination means we
  // no longer have every donation loaded at once. For true totals across
  // all pages, the backend's /analytics/overview endpoint (used on the
  // Dashboard) is the source of truth — this page's cards are a quick
  // glance at what's visible right now.
  const successfulOnPage = donations.filter((d) => d.status === "SUCCESS");
  const failedOnPage = donations.filter((d) => d.status === "FAILED");
  const totalAmountOnPage = successfulOnPage.reduce(
    (sum, d) => sum + Number(d.amount),
    0,
  );

  const showInitialSkeleton = isLoading && donations.length === 0;

  return (
    <div>
      <Topbar title="Donations" />
      <div className="p-8 space-y-6">
        {error && (
          <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-lg text-sm">
            Could not load donations. Is the backend running?
          </div>
        )}
        {statusMutation.isError && (
          <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-lg text-sm">
            Could not update donation status. Please try again.
          </div>
        )}

        {showInitialSkeleton ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <StatsCard
              label="Received (this page)"
              value={`MWK ${totalAmountOnPage.toLocaleString()}`}
              icon={HandCoins}
              accentColor="text-accent"
            />
            <StatsCard
              label="Successful (this page)"
              value={successfulOnPage.length}
              icon={TrendingUp}
              accentColor="text-success"
            />
            <StatsCard
              label="Failed (this page)"
              value={failedOnPage.length}
              icon={XCircle}
              accentColor="text-destructive"
            />
            <StatsCard
              label="Total Records"
              value={meta?.total ?? 0}
              icon={Hash}
              accentColor="text-primary"
            />
          </div>
        )}

        <Card>
          <CardContent className="p-0">
            {showInitialSkeleton ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : donations.length === 0 ? (
              <p className="p-10 text-center text-muted-foreground">
                No donations recorded yet.
              </p>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Donor</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {donations.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="text-muted-foreground">
                          {format(parseISO(d.createdAt), "PP")}
                        </TableCell>
                        <TableCell>
                          <div>{donorLabel(d)}</div>
                          {!d.isAnonymous && d.donorPosition && (
                            <div className="text-xs text-muted-foreground">
                              {d.donorPosition}
                              {d.donorLocation ? ` · ${d.donorLocation}` : ""}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {d.donorPhone || "—"}
                        </TableCell>
                        <TableCell>
                          {categoryLabels[d.category] || d.category}
                        </TableCell>
                        <TableCell>{d.method}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {d.reference || "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={statusStyles[d.status]}
                          >
                            {d.status}
                          </Badge>
                          {d.status === "FAILED" && d.failureReason && (
                            <div className="text-xs text-muted-foreground mt-1 max-w-[200px]">
                              {d.failureReason}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          MWK {Number(d.amount).toLocaleString()}
                        </TableCell>
                        <TableCell>
                          {d.status === "PENDING" && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={
                                    statusMutation.isPending &&
                                    statusMutation.variables?.id === d.id
                                  }
                                >
                                  <MoreVertical size={16} />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() =>
                                    statusMutation.mutate({
                                      id: d.id,
                                      status: "SUCCESS",
                                    })
                                  }
                                  className="text-success"
                                >
                                  <Check size={14} className="mr-2" />
                                  Mark as Received
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    statusMutation.mutate({
                                      id: d.id,
                                      status: "FAILED",
                                    })
                                  }
                                  className="text-destructive"
                                >
                                  <X size={14} className="mr-2" />
                                  Mark as Failed
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {meta && meta.totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t">
                    <p className="text-sm text-muted-foreground">
                      Page {meta.page} of {meta.totalPages} ({meta.total} total)
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page <= 1}
                      >
                        <ChevronLeft size={16} className="mr-1" /> Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPage((p) => Math.min(meta.totalPages, p + 1))
                        }
                        disabled={page >= meta.totalPages}
                      >
                        Next <ChevronRight size={16} className="ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
