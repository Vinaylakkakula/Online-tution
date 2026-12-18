"use client";

import { CommunityManager } from "@/components/academics/community-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminCommunityPage() {
  return (
    <div>
      <PageHeader title="Doubts & Q&A" description="Answer student questions, pin important explanations, and mark doubts resolved." />
      <CommunityManager />
    </div>
  );
}
