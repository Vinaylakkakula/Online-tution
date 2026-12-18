"use client";

import { MaterialsManager } from "@/components/academics/materials-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminMaterialsPage() {
  return (
    <div>
      <PageHeader title="Notes & study materials" description="Upload handwritten notes, formula sheets, DPPs, and worksheets for any batch." />
      <MaterialsManager />
    </div>
  );
}
