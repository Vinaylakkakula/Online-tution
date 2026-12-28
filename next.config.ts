import type { NextConfig } from "next";

// Images uploaded through the CMS are served from Supabase Storage.
const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname || null;
  } catch {
    return null;
  }
})();

const supabaseSrc = supabaseHost ? `https://${supabaseHost} wss://${supabaseHost}` : "";
const reportOnlyCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseSrc} https://*.r2.cloudflarestorage.com https://api.razorpay.com https://lumberjack.razorpay.com`,
  "media-src 'self' blob: https:",
  "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://www.youtube.com https://player.vimeo.com https://drive.google.com",
  "form-action 'self' https://api.razorpay.com",
].join("; ");

const nextConfig: NextConfig = {
  typescript: {
    // Kept from the original project so a type-only issue cannot block a deployment.
    // Run `npm run typecheck` before releasing (see README > Quality checks).
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }] : [],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          // Enforced: rules that cannot break a page.
          { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'" },
          // Full policy, reporting to the browser console only. After checking a preview deployment
          // (sign-in, checkout, video, embeds) with no warnings, move it into the line above.
          { key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  experimental: {
    cpus: 1,
    workerThreads: false,
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
