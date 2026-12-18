"use client";

import { CommunityManager } from "@/components/academics/community-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherCommunityPage() {
  return (
    <div>
      <PageHeader title="Doubts & Q&A" description="Answer questions posted by students in your batches." />
      <CommunityManager />
    </div>
  );
}
