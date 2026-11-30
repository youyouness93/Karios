// Karios brand: the signal-tower mark (red / amber / green + K) and the
// wordmark. The mark is drawn in SVG; the wordmark uses the brand artwork in
// /public/brand so its typography matches the official logo exactly.

type Tone = "dark" | "light";
const K_FILL: Record<Tone, string> = { dark: "#12151B", light: "#F3F5F7" };

/** The mark alone. `tone="light"` for dark backgrounds. */
export function KariosLogo({
  className = "h-8 w-8",
  tone = "dark",
  title = "Karios",
}: {
  className?: string;
  tone?: Tone;
  title?: string;
}) {
  return (
    <svg viewBox="160 100 1118 1218" className={className} role="img" aria-label={title}>
      <rect x="188" y="127" width="278" height="354" rx="50" fill="#E13B2D" />
      <rect x="188" y="532" width="278" height="354" rx="50" fill="#F5A623" />
      <rect x="188" y="937" width="278" height="354" rx="50" fill="#2BB673" />
      <polygon points="517,582 896,127 1225,127 795,643 1250,1291 923,1291 617,857 517,976" fill={K_FILL[tone]} />
    </svg>
  );
}

/** The "Karios" wordmark alone (height-driven). */
export function KariosWordmarkText({ className = "h-5", tone = "dark" }: { className?: string; tone?: Tone }) {
  return <img src={`/brand/karios-wordmark-${tone}.png`} alt="Karios" className={`w-auto ${className}`} draggable={false} />;
}

/** Horizontal lockup: mark + wordmark, `size` = mark height in px. */
export function KariosWordmark({ className = "", tone = "dark", size = 28 }: { className?: string; tone?: Tone; size?: number }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="160 100 1118 1218" style={{ height: size, width: size * (1118 / 1218) }} aria-hidden>
        <rect x="188" y="127" width="278" height="354" rx="50" fill="#E13B2D" />
        <rect x="188" y="532" width="278" height="354" rx="50" fill="#F5A623" />
        <rect x="188" y="937" width="278" height="354" rx="50" fill="#2BB673" />
        <polygon points="517,582 896,127 1225,127 795,643 1250,1291 923,1291 617,857 517,976" fill={K_FILL[tone]} />
      </svg>
      <img src={`/brand/karios-wordmark-${tone}.png`} alt="Karios" style={{ height: Math.round(size * 0.62) }} className="w-auto" draggable={false} />
    </span>
  );
}

/** Stacked official logo (mark above wordmark), for sign-in screens. */
export function KariosStackedLogo({ className = "h-28", tone = "dark" }: { className?: string; tone?: Tone }) {
  return <img src={`/brand/karios-logo-${tone}.png`} alt="Karios" className={`w-auto ${className}`} draggable={false} />;
}
