"use client";

import { MaterialsManager } from "@/components/academics/materials-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherMaterialsManagerPage() {
  return (
    <div>
      <PageHeader title="Study materials" description="Share notes, worksheets and links with your batches." />
      <MaterialsManager />
    </div>
  );
}
