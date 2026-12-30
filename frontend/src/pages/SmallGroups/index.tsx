import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Topbar } from "@/components/Layout/Topbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Users, Plus, Pencil, Trash2, X } from "lucide-react";
import {
  getSmallGroups,
  createSmallGroup,
  updateSmallGroup,
  deleteSmallGroup,
  type SmallGroupInput,
} from "@/api/smallGroups";
import type { SmallGroup } from "@/types";

const emptyForm = {
  name: "",
  description: "",
  meetingDay: "",
  meetingTime: "",
  location: "",
  leaderName: "",
  isExclusive: false,
};

type FormState = typeof emptyForm;

function meetingLabel(g: SmallGroup): string {
  return [g.meetingDay, g.meetingTime].filter(Boolean).join(" · ") || "—";
}

export default function SmallGroups() {
  const queryClient = useQueryClient();

  const {
    data: groups = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["small-groups"],
    queryFn: getSmallGroups,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const invalidateGroups = () =>
    queryClient.invalidateQueries({ queryKey: ["small-groups"] });

  const saveMutation = useMutation({
    mutationFn: ({ id, ...data }: SmallGroupInput & { id?: string }) =>
      id ? updateSmallGroup(id, data) : createSmallGroup(data),
    onSuccess: () => {
      setFormOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      invalidateGroups();
    },
  });

  const removeMutation = useMutation({
    mutationFn: deleteSmallGroup,
    onSuccess: invalidateGroups,
  });

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    saveMutation.reset();
    setFormOpen(true);
  }

  function openEdit(group: SmallGroup) {
    setEditingId(group.id);
    setForm({
      name: group.name,
      description: group.description ?? "",
      meetingDay: group.meetingDay ?? "",
      meetingTime: group.meetingTime ?? "",
      location: group.location ?? "",
      leaderName: group.leaderName ?? "",
      isExclusive: group.isExclusive,
    });
    saveMutation.reset();
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    saveMutation.reset();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || saveMutation.isPending) return;
    saveMutation.mutate({
      id: editingId ?? undefined,
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      meetingDay: form.meetingDay.trim() || undefined,
      meetingTime: form.meetingTime.trim() || undefined,
      location: form.location.trim() || undefined,
      leaderName: form.leaderName.trim() || undefined,
      isExclusive: form.isExclusive,
    });
  }

  const showInitialSkeleton = isLoading && groups.length === 0;

  return (
    <div>
      <Topbar title="Small Groups" />
      <div className="p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Create and manage the church's small groups — meeting details,
            leaders and membership.
          </p>
          <Button onClick={openCreate} className="shrink-0">
            <Plus size={16} className="mr-1" /> New group
          </Button>
        </div>

        {error && (
          <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-lg text-sm">
            Could not load small groups. Is the backend running?
          </div>
        )}
        {removeMutation.isError && (
          <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-lg text-sm">
            Could not delete the group. Please try again.
          </div>
        )}

        {formOpen && (
          <Card className="rounded-xl">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">
                  {editingId ? "Edit group" : "New group"}
                </h2>
                <button
                  type="button"
                  onClick={closeForm}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  aria-label="Close form"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="group-name">Name *</Label>
                    <Input
                      id="group-name"
                      placeholder="e.g. Youth Fellowship"
                      value={form.name}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, name: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="group-description">
                      Description{" "}
                      <span className="text-muted-foreground">(optional)</span>
                    </Label>
                    <textarea
                      id="group-description"
                      rows={3}
                      placeholder="What is this group about?"
                      value={form.description}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, description: e.target.value }))
                      }
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="group-day">
                      Meeting day{" "}
                      <span className="text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="group-day"
                      placeholder="e.g. Saturday"
                      value={form.meetingDay}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, meetingDay: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="group-time">
                      Meeting time{" "}
                      <span className="text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="group-time"
                      placeholder="e.g. 17:00"
                      value={form.meetingTime}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, meetingTime: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="group-location">
                      Location{" "}
                      <span className="text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="group-location"
                      placeholder="e.g. Church Hall"
                      value={form.location}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, location: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="group-leader">
                      Leader{" "}
                      <span className="text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="group-leader"
                      placeholder="e.g. John Banda"
                      value={form.leaderName}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, leaderName: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isExclusive}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        isExclusive: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-input"
                  />
                  Exclusive group (member may join only one)
                </label>

                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    disabled={saveMutation.isPending || !form.name.trim()}
                  >
                    {saveMutation.isPending
                      ? "Saving…"
                      : editingId
                        ? "Save changes"
                        : "Create group"}
                  </Button>
                  <Button type="button" variant="outline" onClick={closeForm}>
                    Cancel
                  </Button>
                  {saveMutation.isError && (
                    <p className="text-sm text-destructive">
                      {(saveMutation.error as Error).message}
                    </p>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <Card className="rounded-xl">
          <CardContent className="p-0">
            {showInitialSkeleton ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : groups.length === 0 ? (
              <p className="p-10 text-center text-muted-foreground">
                No small groups yet — create the first one above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Leader</TableHead>
                      <TableHead>Meets</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead className="text-right">Members</TableHead>
                      <TableHead className="w-24"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groups.map((g) => (
                      <TableRow key={g.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Users size={15} className="text-primary shrink-0" />
                            <span className="font-medium">{g.name}</span>
                            {g.isExclusive && (
                              <Badge
                                variant="outline"
                                className="text-xs bg-accent/15 text-accent border-accent/30"
                              >
                                Exclusive
                              </Badge>
                            )}
                          </div>
                          {g.description && (
                            <p className="text-xs text-muted-foreground mt-1 max-w-[320px] truncate">
                              {g.description}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {g.leaderName || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {meetingLabel(g)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {g.location || "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {g._count?.memberships ?? 0}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEdit(g)}
                            >
                              <Pencil size={15} className="mr-1" /> Edit
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:bg-destructive/10"
                                  disabled={removeMutation.isPending}
                                >
                                  <Trash2 size={15} />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Delete {g.name}?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This permanently deletes this small group
                                    and its {g._count?.memberships ?? 0}{" "}
                                    member(s). This cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    className="bg-destructive hover:bg-destructive/90"
                                    onClick={() =>
                                      removeMutation.mutate(g.id)
                                    }
                                  >
                                    Delete Permanently
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
