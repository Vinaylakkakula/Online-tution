"use client";

import { MaterialsManager } from "@/components/academics/materials-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherMaterialsManagerPage() {
  return (
    <div>
      <PageHeader title="Study materials" description="Students open a subject, then a folder: Textbook, Class Notes, Study Material, Previous Exam Papers or Model Papers." />
      <MaterialsManager />
    </div>
  );
}
