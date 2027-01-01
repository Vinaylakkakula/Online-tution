"use client";

import { MaterialsManager } from "@/components/academics/materials-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminMaterialsPage() {
  return (
    <div>
      <PageHeader title="Notes & study materials" description="Students open a subject, then a folder: Textbook, Class Notes, Study Material, Previous Exam Papers or Model Papers." />
      <MaterialsManager />
    </div>
  );
}
