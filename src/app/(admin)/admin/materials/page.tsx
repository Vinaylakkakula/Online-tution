"use client";

import { MaterialsManager } from "@/components/academics/materials-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminMaterialsPage() {
  return (
    <div>
      <PageHeader title="Notes & study materials" description="Students open a subject, then a folder such as Textbook or Class Notes, and see its files in order." />
      <MaterialsManager />
    </div>
  );
}
