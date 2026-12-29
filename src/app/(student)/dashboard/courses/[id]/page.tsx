"use client";

import { useParams } from "next/navigation";
import { CourseView } from "../course-view";

export default function MyCourse() {
  const { id } = useParams<{ id: string }>();
  return <CourseView id={id} />;
}
