"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, History, Save, Send, Undo2, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { DOCUMENT_CONFIGS } from "@/lib/cms/fields";
import { findMissing } from "@/lib/cms/validate";
import { normaliseDocument } from "@/lib/cms/normalise";
import { discardDraft, loadDestinations, loadDocument, loadPickerOptions, publishEntity, saveDocumentDraft, unpublishEntity, type DocumentState } from "@/lib/cms/actions";
import type { DocumentKey } from "@/lib/cms/types";
import { Btn, ErrorNote, Loading, PageHeader, useConfirm } from "@/components/portal/ui";
import { FieldGrid, type OptionSources } from "./field-renderer";
import { PreviewPanel, StatusLine, VersionHistory, useUnsavedWarning } from "./editor-parts";

type Obj = Record<string, unknown>;
const STRUCTURAL = ["website_settings", "navigation", "footer", "seo"];

/** `part` opens one group of a page on its own. It is still saved and published with the rest of that page. */
export function DocumentEditor({ docKey, part }: { docKey: DocumentKey; part?: { field: string; title: string; description: string } }) {
  const page = DOCUMENT_CONFIGS[docKey];
  const cfg = part ? { ...page, title: part.title, description: part.description } : page;
  const shown = part ? page.fields.filter((f) => f.name === part.field) : page.fields;
  const [state, setState] = useState<DocumentState | null>(null);
  const [value, setValue] = useState<Obj>({});
  const [saved, setSaved] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [sources, setSources] = useState<OptionSources>({});
  const [preview, setPreview] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [history, setHistory] = useState(false);
  const { confirm, dialog } = useConfirm();

  const load = useCallback(async () => {
    setError(null);
    const r = await loadDocument(docKey);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setState(r.data);
    const initial = normaliseDocument(docKey, r.data.draft ?? r.data.published) as unknown as Obj;
    setValue(initial);
    setSaved(JSON.stringify(initial));
  }, [docKey]);

  useEffect(() => {
    void load();
    if (docKey === "homepage") {
      loadPickerOptions().then((r) => r.ok && setSources((s) => ({ ...s, courses: r.data.courses, subjects: r.data.subjects })));
    }
    loadDestinations().then((r) => r.ok && setSources((s) => ({ ...s, ...r.data })));
  }, [docKey, load]);

  const dirty = useMemo(() => state != null && JSON.stringify(value) !== saved, [value, saved, state]);
  useUnsavedWarning(dirty);

  async function save(quiet = false): Promise<boolean> {
    setBusy("save");
    setProblems([]);
    const r = await saveDocumentDraft(docKey, value);
    setBusy(null);
    if (!r.ok) {
      setProblems(r.details ?? []);
      toast.error(r.error);
      return false;
    }
    setSaved(JSON.stringify(value));
    setState((s) => (s ? { ...s, draft: value, draftUpdatedAt: r.data.updatedAt } : s));
    if (!quiet) toast.success("Draft saved. It is not visible on the website until you publish.");
    return true;
  }

  async function openPreview() {
    if (dirty || !state?.draft) {
      if (!(await save(true))) return;
    }
    setPreviewNonce((n) => n + 1);
    setPreview(true);
  }

  async function publish() {
    const missing = findMissing(cfg.fields, value);
    if (missing.length) {
      setProblems(missing);
      toast.error("Please complete the required fields before publishing.");
      return;
    }
    const ok = await confirm({
      title: `Publish ${cfg.title}?`,
      message: (part ? `This also publishes any other unpublished changes on the ${page.title} page. ` : "") + "Your changes will appear on the public website straight away. The current published version is kept in the version history.",
      confirmLabel: "Publish now",
    });
    if (!ok) return;
    if ((dirty || !state?.draft) && !(await save(true))) return;
    setBusy("publish");
    const r = await publishEntity("document", docKey);
    setBusy(null);
    if (!r.ok) {
      setProblems(r.details ?? []);
      toast.error(r.error);
      return;
    }
    toast.success("Published. The website now shows these changes.");
    await load();
  }

  async function unpublish() {
    const ok = await confirm({
      title: `Unpublish ${cfg.title}?`,
      message: "This page will show an 'is being updated' message to visitors. The content is kept as a draft so you can publish it again.",
      confirmLabel: "Unpublish",
      danger: true,
    });
    if (!ok) return;
    setBusy("unpublish");
    const r = await unpublishEntity("document", docKey);
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    toast.success("Unpublished.");
    await load();
  }

  async function discard() {
    const ok = await confirm({ title: "Discard draft?", message: (part ? `This removes all unpublished changes of the ${page.title} page. ` : "") + "Unpublished changes will be removed and the editor will show the published version.", confirmLabel: "Discard draft", danger: true });
    if (!ok) return;
    setBusy("discard");
    const r = await discardDraft("document", docKey);
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    toast.success("Draft discarded.");
    await load();
  }

  if (error) return <ErrorNote message={error} onRetry={load} />;
  if (!state) return <Loading label="Loading editor..." />;

  return (
    <div>
      {dialog}
      <PageHeader title={cfg.title} description={cfg.description} />
      <div className="sticky top-16 z-10 -mx-4 mb-6 border-b border-slate-100 bg-canvas/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <StatusLine publishedAt={state.publishedAt} draftAt={state.draftUpdatedAt} dirty={dirty} isPublished={!!state.published} />
          <div className="flex flex-wrap gap-2">
            <Btn variant="secondary" size="sm" onClick={() => setHistory(true)}>
              <History className="h-4 w-4" /> History
            </Btn>
            {state.draft && (
              <Btn variant="ghost" size="sm" onClick={discard} loading={busy === "discard"} disabled={!state.published}>
                <Undo2 className="h-4 w-4" /> Discard draft
              </Btn>
            )}
            {state.published && !part && !STRUCTURAL.includes(docKey) && (
              <Btn variant="ghost" size="sm" onClick={unpublish} loading={busy === "unpublish"}>
                <EyeOff className="h-4 w-4" /> Unpublish
              </Btn>
            )}
            <Btn variant="secondary" size="sm" onClick={openPreview} loading={busy === "save" && preview}>
              <Eye className="h-4 w-4" /> Preview
            </Btn>
            <Btn variant="secondary" size="sm" onClick={() => save()} loading={busy === "save"} disabled={!dirty}>
              <Save className="h-4 w-4" /> Save draft
            </Btn>
            <Btn variant="success" size="sm" onClick={publish} loading={busy === "publish"} disabled={!dirty && !state.draft}>
              <Send className="h-4 w-4" /> Publish
            </Btn>
          </div>
        </div>
      </div>

      {problems.length > 0 && (
        <div className="mb-6 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-800" role="alert">
          <p className="font-semibold">Please fix the following:</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm sm:p-6">
        <FieldGrid fields={shown} value={value} onChange={setValue} sources={sources} />
      </div>

      <PreviewPanel path={cfg.previewPath} open={preview} onClose={() => setPreview(false)} nonce={previewNonce} />
      <VersionHistory type="document" id={docKey} open={history} onClose={() => setHistory(false)} onRestored={load} />
    </div>
  );
}
