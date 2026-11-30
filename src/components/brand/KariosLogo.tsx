/** Karios mark: a three-light signal tower (down / under repair / running). */
export function KariosLogo({ className = "h-8 w-8", title = "Karios" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={title}>
      <rect width="64" height="64" rx="14" fill="#0f172a" />
      <rect x="22" y="9" width="20" height="13" rx="4" fill="#ef4444" />
      <rect x="22" y="25" width="20" height="13" rx="4" fill="#f59e0b" />
      <rect x="22" y="41" width="20" height="13" rx="4" fill="#22c55e" />
      <rect x="18" y="56" width="28" height="3" rx="1.5" fill="#94a3b8" />
    </svg>
  );
}

/** Logo + wordmark. */
export function KariosWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <KariosLogo className="h-7 w-7 shrink-0" />
      <span className="font-black tracking-tight">Karios</span>
    </span>
  );
}
