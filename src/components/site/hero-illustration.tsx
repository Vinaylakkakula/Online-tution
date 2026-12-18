/** Built-in learning illustration used when no hero image is uploaded. Pure SVG, no external assets. */
export function HeroIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 440" className={className} role="img" aria-label="Laptop with a maths lesson, books, a globe and floating science symbols">
      <defs>
        <linearGradient id="hi-screen" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#eef3ff" />
          <stop offset="1" stopColor="#e9f5ff" />
        </linearGradient>
      </defs>

      {/* soft backdrop */}
      <path d="M78 120C110 46 214 18 300 34s176 60 186 150-40 168-130 196-206 10-258-48S46 194 78 120Z" fill="#e9f5ff" />
      <circle cx="430" cy="92" r="36" fill="#fff7dc" />
      <circle cx="96" cy="350" r="26" fill="#f1edff" />

      {/* desk */}
      <rect x="70" y="348" width="380" height="14" rx="7" fill="#c9d6f7" />

      {/* laptop */}
      <g className="animate-float-slow" style={{ transformOrigin: "260px 260px" }}>
        <rect x="150" y="150" width="230" height="150" rx="14" fill="#1d2747" />
        <rect x="162" y="162" width="206" height="126" rx="8" fill="url(#hi-screen)" />
        {/* lesson on screen */}
        <rect x="176" y="176" width="84" height="10" rx="5" fill="#2453d6" />
        <rect x="176" y="194" width="58" height="7" rx="3.5" fill="#9fb3ea" />
        <text x="178" y="236" fontFamily="var(--font-heading), sans-serif" fontSize="24" fontWeight="600" fill="#1d2747">a² + b² = c²</text>
        <path d="M290 270V230M310 270v-28M330 270v-50M350 270v-36" stroke="#0f9f8f" strokeWidth="10" strokeLinecap="round" />
        <path d="M134 300h262l18 40H116l18-40Z" fill="#2453d6" />
        <rect x="236" y="318" width="58" height="6" rx="3" fill="#1a3da3" />
      </g>

      {/* books */}
      <g>
        <rect x="392" y="300" width="90" height="18" rx="5" fill="#6d4ef0" />
        <rect x="398" y="282" width="80" height="18" rx="5" fill="#ffcf4a" />
        <rect x="388" y="264" width="86" height="18" rx="5" fill="#0f9f8f" />
        <rect x="402" y="270" width="40" height="4" rx="2" fill="#fff" opacity=".7" />
        <rect x="408" y="288" width="34" height="4" rx="2" fill="#fff" opacity=".7" />
        <rect x="398" y="330" width="88" height="18" rx="5" fill="#f76707" />
      </g>

      {/* globe */}
      <g>
        <rect x="88" y="336" width="44" height="12" rx="4" fill="#1a3da3" />
        <path d="M110 336v-14" stroke="#1a3da3" strokeWidth="5" />
        <circle cx="110" cy="290" r="34" fill="#7dd3fc" />
        <path d="M92 272c10 4 14 12 10 20s4 16 14 14M124 262c-6 8 2 12 8 16M118 318c4-8 12-10 18-8" stroke="#2f9e44" strokeWidth="8" strokeLinecap="round" fill="none" />
        <circle cx="110" cy="290" r="34" fill="none" stroke="#1a3da3" strokeWidth="4" />
      </g>

      {/* floating symbols */}
      <g className="animate-float" style={{ animationDelay: "-1s" }}>
        <circle cx="120" cy="150" r="30" fill="#fff" stroke="#e6ecfb" strokeWidth="3" />
        <text x="120" y="161" textAnchor="middle" fontFamily="var(--font-heading), serif" fontSize="30" fontWeight="600" fill="#2453d6">π</text>
      </g>
      <g className="animate-float" style={{ animationDelay: "-2.5s" }}>
        <circle cx="410" cy="190" r="30" fill="#fff" stroke="#e6ecfb" strokeWidth="3" />
        <g stroke="#6d4ef0" strokeWidth="3" fill="none">
          <ellipse cx="410" cy="190" rx="18" ry="7" />
          <ellipse cx="410" cy="190" rx="18" ry="7" transform="rotate(60 410 190)" />
          <ellipse cx="410" cy="190" rx="18" ry="7" transform="rotate(-60 410 190)" />
        </g>
        <circle cx="410" cy="190" r="3.5" fill="#6d4ef0" />
      </g>
      <g className="animate-float" style={{ animationDelay: "-4s" }}>
        <rect x="222" y="70" width="76" height="40" rx="20" fill="#fff" stroke="#e6ecfb" strokeWidth="3" />
        <text x="260" y="97" textAnchor="middle" fontFamily="var(--font-heading), sans-serif" fontSize="18" fontWeight="600" fill="#0f9f8f">ABC</text>
      </g>
      <g className="animate-float" style={{ animationDelay: "-3s" }}>
        <rect x="330" y="96" width="70" height="36" rx="18" fill="#fff" stroke="#e6ecfb" strokeWidth="3" />
        <text x="365" y="120" textAnchor="middle" fontFamily="var(--font-heading), sans-serif" fontSize="16" fontWeight="600" fill="#d9480f">H₂O</text>
      </g>

      {/* stars and sparkles */}
      <path d="M182 104l5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2 5-11Z" fill="#ffcf4a" />
      <path d="M462 250l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-7Z" fill="#ffcf4a" />
      <circle cx="60" cy="220" r="5" fill="#0f9f8f" />
      <circle cx="476" cy="140" r="5" fill="#2453d6" />

      {/* pencil */}
      <g transform="rotate(-30 300 380)">
        <rect x="240" y="372" width="96" height="14" rx="3" fill="#ffcf4a" />
        <path d="M336 372l18 7-18 7v-14Z" fill="#f2d8b6" />
        <rect x="232" y="372" width="10" height="14" rx="2" fill="#d6336c" />
      </g>
    </svg>
  );
}

/** Small decorative illustration per subject colour (used on subject cards without an uploaded image). */
export function SubjectBlob({ tone, className }: { tone: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <path d="M22 34C34 10 78 4 98 24s16 62-6 78-62 14-76-6S10 58 22 34Z" fill={tone} opacity=".14" />
      <circle cx="98" cy="22" r="6" fill={tone} opacity=".35" />
      <circle cx="18" cy="92" r="4" fill={tone} opacity=".35" />
    </svg>
  );
}
