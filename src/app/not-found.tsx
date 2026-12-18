import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-[70vh] place-items-center bg-[#e9f5ff] px-4 text-center">
      <div>
        <p className="font-display text-7xl font-semibold text-[#2453d6]">404</p>
        <h1 className="mt-4 font-display text-3xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-ink-soft">The page you are looking for does not exist or has moved.</p>
        <Link href="/" className="mt-8 inline-block rounded-2xl bg-[#2453d6] px-6 py-3 font-semibold text-white hover:bg-[#1a3da3]">
          Back to home
        </Link>
      </div>
    </main>
  );
}
