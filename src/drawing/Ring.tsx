// The one mark of the app. A pink ring: a student is stuck here. A green ring with a tick: fixed.
export const Ring = ({ children, className = "mark" }: { children?: React.ReactNode; className?: string }) => (
  <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
    <circle className="ringLine" cx="50" cy="50" r="44" />
    <text x="50" y="50" dominantBaseline="central" className={String(children ?? "").length > 2 ? "small" : ""}>{children}</text>
  </svg>
);
// `second`: fixed on the second try, a full disc, so the two never differ by colour alone.
export const Tick = ({ className = "mark", second }: { className?: string; second?: boolean }) => (
  <svg className={second ? `${className} tick second` : `${className} tick`} viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="44" /><path d="M30 52l14 15 26-32" pathLength="1" />
  </svg>
);
