"use client";

import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { isMobileNumber } from "@/lib/phone";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/context/auth-context";
import { Btn, Field, Loading, PageHeader, Panel, inputCls } from "@/components/portal/ui";
import { Avatar, useProfilePhoto } from "./profile-photo";

/** The signed-in person's own details. Class and parent details are for students only. */
export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [form, setForm] = useState({ full_name: "", phone: "", guardian_name: "", guardian_phone: "" });
  const [busy, setBusy] = useState(false);
  const photo = useProfilePhoto();
  useEffect(() => {
    if (user) setForm({ full_name: user.full_name, phone: user.phone ?? "", guardian_name: user.guardian_name ?? "", guardian_phone: user.guardian_phone ?? "" });
  }, [user]);
  if (!user) return <Loading />;
  const student = user.role === "student";

  async function save() {
    if (form.full_name.trim().length < 2) return toast.error("Enter your name.");
    if ((student || form.phone.trim()) && !isMobileNumber(form.phone)) return toast.error("Enter your 10-digit phone number.");
    if (student && form.guardian_phone && !isMobileNumber(form.guardian_phone)) return toast.error("Check the parent or guardian's phone number.");
    setBusy(true);
    const { error } = await createClient().from("profiles").update({ full_name: form.full_name.trim(), phone: form.phone.trim() || null, ...(student && { guardian_name: form.guardian_name.trim() || null, guardian_phone: form.guardian_phone.trim() || null }) }).eq("id", user!.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    await refreshProfile();
    toast.success("Profile saved.");
  }

  return (
    <div>
      <PageHeader title="My profile" />
      <Panel>
        <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-6">
          {photo.input}
          <Avatar user={user} className="h-20 w-20 text-3xl" />
          <div>
            <div className="flex flex-wrap gap-2">
              <Btn variant="secondary" onClick={photo.choose} loading={photo.busy}><Camera className="h-4 w-4" aria-hidden="true" /> {photo.hasPhoto ? "Change photo" : "Add photo"}</Btn>
              {photo.hasPhoto && <Btn variant="ghost" onClick={photo.remove} disabled={photo.busy}>Remove</Btn>}
            </div>
            <p className="mt-2 text-xs text-ink-soft">JPG or PNG. Only you and the school office can see it.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={inputCls} /></Field>
          <Field label="E-mail (login)" help={student ? "Contact the school office to change your login e-mail." : undefined}><input value={user.email ?? ""} disabled className={inputCls} /></Field>
          {student && <Field label="Class" help="Your class is updated by the school office."><input value={user.class_level ?? "Not set"} disabled className={inputCls} /></Field>}
          <Field label="Phone number"><input type="tel" required={student} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} /></Field>
          {student && <Field label="Parent / guardian name"><input value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className={inputCls} /></Field>}
          {student && <Field label="Parent / guardian phone"><input value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} className={inputCls} /></Field>}
        </div>
        <div className="mt-5"><Btn onClick={save} loading={busy}>Save changes</Btn></div>
      </Panel>
    </div>
  );
}
