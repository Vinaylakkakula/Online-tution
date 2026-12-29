import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";

export default function RegisterPage() {
  return (
    <div className="m-card-in rounded-3xl bg-surface p-7 shadow-xl shadow-brown-900/10 sm:p-9">
      <h1 className="font-display text-3xl font-semibold text-ink">Student registration</h1>
      <p className="mt-2 text-ink-soft">Create a student account for Classes 6 to 10. We will verify the e-mail address with a one-time code.</p>
      <div className="mt-7">
        <RegisterForm />
      </div>
      <p className="mt-8 text-center text-sm text-ink-soft">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
