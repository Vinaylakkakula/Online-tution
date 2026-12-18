"use client";

import { useState } from "react";
import { Plus, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createAccount } from "@/lib/admin/actions";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, Panel, Table, Td, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { useAuth } from "@/context/auth-context";

type Person = { id: string; full_name: string; email: string | null; phone: string | null; role: string; is_active: boolean };

export default function TeachersPage() {
  const { user } = useAuth();
  const data = useData(async () => {
    const s = createClient();
    const [staff, batches] = await Promise.all([
      s.from("profiles").select("id,full_name,email,phone,role,is_active").in("role", ["faculty", "admin", "super_admin"]).order("full_name").then((r) => must(r) as Person[]),
      s.from("batches").select("id,name,teacher_id,is_active").then((r) => must(r) as { id: string; name: string; teacher_id: string | null; is_active: boolean }[]),
    ]);
    return { staff, batches };
  });
  const [adding, setAdding] = useState<{ full_name: string; email: string } | null>(null);
  const [promoteEmail, setPromoteEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();

  async function add() {
    if (!adding) return;
    setBusy(true);
    const r = await createAccount({ ...adding, role: "faculty" });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Teacher account created. They sign in at /login with their e-mail.");
    setAdding(null);
    void data.reload();
  }

  async function promote() {
    const email = promoteEmail.trim().toLowerCase();
    if (!email) return;
    const s = createClient();
    const { data: p, error } = await s.from("profiles").select("id,full_name,role").eq("email", email).maybeSingle();
    if (error) return toast.error(error.message);
    if (!p) return toast.error("No account with that e-mail. Ask them to register first, or use 'Add teacher'.");
    if (!(await confirm({ title: `Make ${p.full_name} a teacher?`, message: "They will get the teacher dashboard and lose access to the student dashboard.", confirmLabel: "Make teacher" }))) return;
    const { error: e2 } = await s.from("profiles").update({ role: "faculty" }).eq("id", p.id);
    if (e2) return toast.error(e2.message);
    toast.success(`${p.full_name} is now a teacher.`);
    setPromoteEmail("");
    void data.reload();
  }

  async function setRole(p: Person, role: string) {
    if (p.id === user?.id) return toast.error("You cannot change your own role.");
    const labels: Record<string, string> = { faculty: "teacher", admin: "administrator", student: "student" };
    if (!(await confirm({ title: `Change ${p.full_name} to ${labels[role]}?`, message: role === "admin" ? "Administrators can edit the whole website and all student records." : "Their dashboard access will change straight away.", confirmLabel: "Change role", danger: role === "admin" }))) return;
    const { error } = await createClient().from("profiles").update({ role }).eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Role updated.");
    void data.reload();
  }

  async function toggle(p: Person) {
    if (p.id === user?.id) return toast.error("You cannot deactivate your own account.");
    if (!(await confirm({ title: p.is_active ? `Deactivate ${p.full_name}?` : `Reactivate ${p.full_name}?`, message: p.is_active ? "They will not be able to sign in." : "They will be able to sign in again.", confirmLabel: p.is_active ? "Deactivate" : "Reactivate", danger: p.is_active }))) return;
    const { error } = await createClient().from("profiles").update({ is_active: !p.is_active }).eq("id", p.id);
    if (error) return toast.error(error.message);
    void data.reload();
  }

  const roleLabel = (r: string) => (r === "faculty" ? "Teacher" : r === "super_admin" ? "Super admin" : "Admin");
  return (
    <div>
      {dialog}
      <PageHeader title="Teachers & staff" description="Teacher accounts see only their own batches. Assign teachers to batches from Batches & timetable." actions={<Btn onClick={() => setAdding({ full_name: "", email: "" })}><Plus className="h-4 w-4" /> Add teacher</Btn>} />
      <Panel title="Make an existing user a teacher" className="mb-6">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input type="email" value={promoteEmail} onChange={(e) => setPromoteEmail(e.target.value)} placeholder="their-email@gmail.com" className={inputCls} aria-label="E-mail of the user" />
          <Btn onClick={promote}>Make teacher</Btn>
        </div>
      </Panel>
      {data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : data.loading || !data.data ? (
        <Loading />
      ) : !data.data.staff.length ? (
        <Empty title="No staff yet" />
      ) : (
        <Table head={["Name", "Role", "Batches", "Status", ""]}>
          {data.data.staff.map((p) => {
            const mine = data.data!.batches.filter((b) => b.teacher_id === p.id && b.is_active);
            return (
              <tr key={p.id}>
                <Td><p className="font-semibold">{p.full_name}</p><p className="text-xs text-ink-soft">{p.email}</p></Td>
                <Td><Badge tone={p.role === "faculty" ? "blue" : "purple"}>{roleLabel(p.role)}</Badge></Td>
                <Td className="text-xs">{mine.length ? mine.map((b) => b.name).join(", ") : "–"}</Td>
                <Td>{p.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}</Td>
                <Td className="whitespace-nowrap text-right">
                  {p.role === "faculty" && <Btn size="sm" variant="ghost" onClick={() => setRole(p, "student")}>Make student</Btn>}
                  {p.role === "faculty" && <Btn size="sm" variant="ghost" onClick={() => setRole(p, "admin")}>Make admin</Btn>}
                  {p.role === "admin" && p.id !== user?.id && <Btn size="sm" variant="ghost" onClick={() => setRole(p, "faculty")}>Make teacher</Btn>}
                  {p.role !== "super_admin" && p.id !== user?.id && (
                    <Btn size="sm" variant="ghost" onClick={() => toggle(p)} aria-label={p.is_active ? "Deactivate" : "Reactivate"}>{p.is_active ? <UserX className="h-3.5 w-3.5 text-red-600" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-600" />}</Btn>
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
      <Modal open={!!adding} onClose={() => setAdding(null)} title="Add teacher" footer={<><Btn variant="secondary" onClick={() => setAdding(null)}>Cancel</Btn><Btn onClick={add} loading={busy}>Create account</Btn></>}>
        {adding && (
          <div className="space-y-4">
            <Field label="Full name"><input value={adding.full_name} onChange={(e) => setAdding({ ...adding, full_name: e.target.value })} className={inputCls} /></Field>
            <Field label="E-mail (used to sign in)"><input type="email" value={adding.email} onChange={(e) => setAdding({ ...adding, email: e.target.value })} className={inputCls} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
