import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-[70vh] place-items-center bg-cream px-4 text-center">
      <div>
        <p className="font-display text-7xl font-semibold text-accent">404</p>
        <h1 className="mt-4 font-display text-3xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-ink-soft">The page you are looking for does not exist or has moved.</p>
        <Link href="/" className="mt-8 inline-block rounded-2xl bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark">
          Back to home
        </Link>
      </div>
    </main>
  );
}
