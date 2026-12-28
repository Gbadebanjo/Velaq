import { ICONS } from "./icons-data";

/** A line icon from the Velaq design system, drawn exactly as in the prototype. */
export function Ic({ k, c = "currentColor", s = 20 }: { k: string; c?: string; s?: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[k] ?? ICONS.grid} />
    </svg>
  );
}
