"use client";

import { useEffect, useState } from "react";
import { History, Monitor, RefreshCw, RotateCcw, Smartphone, Tablet, X } from "lucide-react";
import { toast } from "sonner";
import { cn, formatDateTime } from "@/lib/utils";
import { listVersions, restoreVersion, type VersionInfo } from "@/lib/cms/actions";
import type { EntityType } from "@/lib/cms/types";
import { Badge, Btn, Empty, ErrorNote, Loading, Modal, useConfirm } from "@/components/portal/ui";

const DEVICES = [
  { key: "desktop", label: "Desktop", width: 1280, icon: Monitor },
  { key: "tablet", label: "Tablet", width: 820, icon: Tablet },
  { key: "mobile", label: "Mobile", width: 390, icon: Smartphone },
] as const;

/**
 * Live preview of the public website with drafts applied. The iframe goes through
 * /api/preview, which turns on preview mode only for signed-in administrators.
 */
export function PreviewPanel({ path, open, onClose, nonce }: { path: string; open: boolean; onClose: () => void; nonce: number }) {
  const [device, setDevice] = useState<(typeof DEVICES)[number]["key"]>("desktop");
  const [reloadKey, setReloadKey] = useState(0);
  const [boxWidth, setBoxWidth] = useState(1000);
  const [boxHeight, setBoxHeight] = useState(700);
  const [box, setBox] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!box) return;
    const ro = new ResizeObserver(([e]) => {
      setBoxWidth(e.contentRect.width);
      setBoxHeight(e.contentRect.height);
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);

  if (!open) return null;
  const width = DEVICES.find((d) => d.key === device)!.width;
  const scale = Math.min(1, (boxWidth - 16) / width);
  const src = `/api/preview?path=${encodeURIComponent(path)}&v=${nonce}-${reloadKey}`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Website preview">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3">
        <div>
          <p className="font-display font-semibold text-ink">Preview (unpublished drafts)</p>
          <p className="text-xs text-ink-soft">Visitors cannot see these changes until you publish them.</p>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Device size">
          {DEVICES.map((d) => (
            <button key={d.key} type="button" aria-pressed={device === d.key} onClick={() => setDevice(d.key)} className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold", device === d.key ? "bg-surface text-accent shadow-sm" : "text-ink-soft")}>
              <d.icon className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">{d.label}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Btn size="sm" variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw className="h-4 w-4" /> Reload
          </Btn>
          <Btn size="sm" variant="secondary" onClick={onClose}>
            <X className="h-4 w-4" /> Close
          </Btn>
        </div>
      </div>
      <div ref={setBox} className="flex flex-1 justify-center overflow-auto p-4">
        <div style={{ width: width * scale, height: Math.max(300, boxHeight - 32) }} className="relative shrink-0">
          <iframe
            key={`${src}-${device}`}
            src={src}
            title="Website preview"
            style={{ width, height: Math.max(300, boxHeight - 32) / scale, transform: `scale(${scale})`, transformOrigin: "top left" }}
            className="absolute left-0 top-0 rounded-xl border-0 bg-surface shadow-2xl"
          />
        </div>
      </div>
    </div>
  );
}

export function VersionHistory({ type, id, open, onClose, onRestored }: { type: EntityType; id: string; open: boolean; onClose: () => void; onRestored: () => void }) {
  const [items, setItems] = useState<VersionInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();

  useEffect(() => {
    if (!open) return;
    setItems(null);
    setError(null);
    listVersions(type, id).then((r) => (r.ok ? setItems(r.data) : setError(r.error)));
  }, [open, type, id]);

  async function restore(v: VersionInfo) {
    const ok = await confirm({
      title: `Restore version ${v.version_no}?`,
      message: "This copies the selected version into your draft. Nothing changes on the public website until you publish.",
      confirmLabel: "Restore as draft",
    });
    if (!ok) return;
    setBusy(v.id);
    const r = await restoreVersion(v.id);
    setBusy(null);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success("Version restored as a draft. Review it, then publish.");
    onRestored();
    onClose();
  }

  const tone = (a: string) => (a === "publish" ? "green" : a === "delete" ? "red" : a === "archive" ? "slate" : "yellow");

  return (
    <Modal open={open} onClose={onClose} title="Version history">
      {dialog}
      {error ? (
        <ErrorNote message={error} />
      ) : !items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Empty title="No versions yet" text="A version is saved every time this content is published, unpublished, archived or deleted." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <History className="h-4 w-4 text-ink-soft" aria-hidden="true" /> Version {v.version_no} <Badge tone={tone(v.action)}>{v.action}</Badge>
                </p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {formatDateTime(v.created_at)}
                  {v.created_by_name ? ` by ${v.created_by_name}` : ""}
                </p>
              </div>
              <Btn size="sm" variant="secondary" onClick={() => restore(v)} loading={busy === v.id}>
                <RotateCcw className="h-4 w-4" /> Restore
              </Btn>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export function StatusLine({ publishedAt, draftAt, dirty, isPublished }: { publishedAt?: string | null; draftAt?: string | null; dirty: boolean; isPublished: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {isPublished ? <Badge tone="green">Published{publishedAt ? ` ${formatDateTime(publishedAt)}` : ""}</Badge> : <Badge tone="slate">Not published</Badge>}
      {draftAt && <Badge tone="yellow">Unpublished draft saved {formatDateTime(draftAt)}</Badge>}
      {dirty && <Badge tone="red">Unsaved changes</Badge>}
    </div>
  );
}

/** Warn before leaving the page with unsaved changes. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
}
