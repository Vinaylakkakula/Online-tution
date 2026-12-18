"use client";

import Link from "next/link";
import { ArrowRight, Eye } from "lucide-react";
import { loadCmsOverview } from "@/lib/cms/actions";
import { COLLECTION_CONFIGS, DOCUMENT_CONFIGS } from "@/lib/cms/fields";
import { formatDateTime } from "@/lib/utils";
import { Badge, ErrorNote, Loading, PageHeader, Panel } from "@/components/portal/ui";
import { useData } from "@/components/portal/use-data";

export default function WebsiteOverviewPage() {
  const { data, error, loading, reload } = useData(async () => {
    const r = await loadCmsOverview();
    if (!r.ok) throw new Error(r.error);
    return r.data;
  });
  return (
    <div>
      <PageHeader
        title="Website management"
        description="Everything on the public website is edited here. Save drafts, preview them, then publish. Published changes appear on the website immediately."
        actions={
          <a href="/api/preview?path=/" target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink ring-1 ring-slate-200 hover:bg-slate-50">
            <Eye className="h-4 w-4" /> Preview whole site with drafts
          </a>
        }
      />
      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Pages and site-wide settings">
            <ul className="divide-y divide-slate-100">
              {Object.values(DOCUMENT_CONFIGS).map((d) => {
                const s = data.documents[d.key];
                return (
                  <li key={d.key}>
                    <Link href={`/admin/website/${d.key}`} className="flex items-center justify-between gap-3 py-3 hover:text-[#2453d6]">
                      <span>
                        <span className="block font-semibold">{d.title}</span>
                        <span className="text-xs text-ink-soft">{s?.publishedAt ? `Published ${formatDateTime(s.publishedAt)}` : "Not published"}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {s?.hasDraft && <Badge tone="yellow">draft</Badge>}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <div className="space-y-6">
            <Panel title="Content collections">
              <ul className="divide-y divide-slate-100">
                {Object.values(COLLECTION_CONFIGS).map((c) => {
                  const s = data.collections[c.table];
                  return (
                    <li key={c.table}>
                      <Link href={`/admin/website/${c.table}`} className="flex items-center justify-between gap-3 py-3 hover:text-[#2453d6]">
                        <span className="font-semibold">{c.title}</span>
                        <span className="flex flex-wrap items-center justify-end gap-1.5">
                          <Badge tone="green">{s?.published ?? 0} live</Badge>
                          {(s?.drafts ?? 0) > 0 && <Badge tone="slate">{s.drafts} draft</Badge>}
                          {(s?.pending ?? 0) > 0 && <Badge tone="yellow">{s.pending} changed</Badge>}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
            <Panel title="Website enquiries">
              <Link href="/admin/enquiries" className="flex items-center justify-between hover:text-[#2453d6]">
                <span>
                  <span className="font-display text-3xl font-semibold">{data.newEnquiries}</span> <span className="text-sm text-ink-soft">new contact form message{data.newEnquiries === 1 ? "" : "s"}</span>
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
