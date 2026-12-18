"use client";

import { useState } from "react";
import { CalendarClock, Copy, ExternalLink, Radio, ShieldCheck, Video } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, Modal, PageHeader } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { loadStudentBase } from "../shared";

type LiveClass = {
  id: string;
  batch_id: string | null;
  subject_id: string | null;
  teacher_id: string | null;
  title: string;
  description: string | null;
  scheduled_at: string;
  duration_minutes: number;
  meeting_url: string | null;
  meeting_id: string | null;
  passcode: string | null;
  meeting_provider: string | null;
  status: "upcoming" | "live" | "completed" | "cancelled";
  recording_url: string | null;
};

export default function StudentLiveClassesPage() {
  const [filter, setFilter] = useState<"all" | "live" | "upcoming" | "completed">("all");
  const [joinTarget, setJoinTarget] = useState<LiveClass | null>(null);

  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const classes = must(
      await createClient()
        .from("live_classes")
        .select("id,batch_id,subject_id,teacher_id,title,description,scheduled_at,duration_minutes,meeting_url,meeting_id,passcode,meeting_provider,status,recording_url")
        .neq("status", "cancelled")
        .order("scheduled_at", { ascending: false })
    ) as LiveClass[];
    return { ...base, classes };
  });

  const filtered = (data?.classes ?? []).filter((c) => (filter === "all" ? true : c.status === filter));
  const liveCount = (data?.classes ?? []).filter((c) => c.status === "live").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live classes"
        description="Join scheduled Zoom and Google Meet sessions for your batches, or watch completed session recordings."
        actions={liveCount > 0 ? <Badge tone="red">{liveCount} live now</Badge> : undefined}
      />

      <div className="flex flex-wrap gap-2">
        {(["all", "live", "upcoming", "completed"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition ${
              filter === f ? "bg-[#6d4ef0] text-white" : "bg-white text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f === "live" ? "Live now" : f}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No live classes found" text="Scheduled live classes for your batches will appear here." icon={<Radio className="h-6 w-6" />} />
      ) : (
        <ul className="space-y-4">
          {filtered.map((c) => (
            <li
              key={c.id}
              className={`rounded-2xl border p-5 shadow-sm ${
                c.status === "live" ? "border-red-200 bg-gradient-to-r from-red-50/60 to-white" : "border-slate-100 bg-white"
              }`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={c.status === "live" ? "red" : c.status === "upcoming" ? "blue" : "green"}>
                      {c.status === "live" ? "● LIVE NOW" : c.status}
                    </Badge>
                    <Badge tone="purple">{c.meeting_provider === "google_meet" ? "Google Meet" : c.meeting_provider === "zoom" ? "Zoom" : "Live Class"}</Badge>
                    <span className="text-xs text-ink-soft">{[data.batchName(c.batch_id), data.subjectName(c.subject_id), data.staffName(c.teacher_id)].filter(Boolean).join(" · ")}</span>
                  </div>
                  <h2 className="font-display text-lg font-semibold text-ink">{c.title}</h2>
                  <p className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
                    <CalendarClock className="h-3.5 w-3.5" /> {formatDateTime(c.scheduled_at)} · {c.duration_minutes} mins
                  </p>
                  {c.description && <p className="text-sm text-ink-soft">{c.description}</p>}
                </div>

                <div className="flex flex-wrap gap-2">
                  {c.status !== "completed" && c.meeting_url && (
                    <Btn variant={c.status === "live" ? "danger" : "primary"} onClick={() => setJoinTarget(c)}>
                      <Video className="h-4 w-4" /> {c.status === "live" ? "Join live class" : "Class details"}
                    </Btn>
                  )}
                  {c.recording_url && (
                    <a
                      href={c.recording_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                    >
                      <ExternalLink className="h-4 w-4" /> Watch recording
                    </a>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!joinTarget} onClose={() => setJoinTarget(null)} title={joinTarget?.title ?? "Join live class"}>
        {joinTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-4 text-sm space-y-2">
              <p className="flex items-center gap-2 font-semibold text-ink">
                <ShieldCheck className="h-4 w-4 text-[#0f9f8f]" /> Classroom access details
              </p>
              <p className="text-ink-soft">Scheduled: {formatDateTime(joinTarget.scheduled_at)}</p>
              {joinTarget.meeting_id && <p className="text-ink-soft">Meeting ID: <strong className="text-ink">{joinTarget.meeting_id}</strong></p>}
              {joinTarget.passcode && (
                <div className="flex items-center gap-2">
                  <span className="text-ink-soft">Passcode: <strong className="text-ink">{joinTarget.passcode}</strong></span>
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      void navigator.clipboard?.writeText(joinTarget.passcode!);
                      toast.success("Passcode copied.");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Btn>
                </div>
              )}
            </div>
            {joinTarget.meeting_url && (
              <a
                href={joinTarget.meeting_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2453d6] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1a3da3]"
              >
                <ExternalLink className="h-4 w-4" /> Launch {joinTarget.meeting_provider === "google_meet" ? "Google Meet" : "Zoom"} now
              </a>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
