import Link from "next/link";
import s from "./brand.module.css";

/** Placify mark: a P whose bowl holds a gold verification tick (verified, then placed). */
export function PlacifyMark({ size = 40, tone = "navy" }: { size?: number; tone?: "navy" | "light" | "ink" }) {
  const tile = tone === "light" ? "#ffffff" : tone === "ink" ? "#071428" : "#0b1f3f";
  const letter = tone === "light" ? "#0b1f3f" : "#ffffff";
  const tick = tone === "light" ? "#b8903a" : "#d9b25a";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill={tile} />
      <path
        d="M21.5 50.5V13.5h13.5a11.75 11.75 0 0 1 0 23.5H21.5"
        stroke={letter}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M29.3 25.4l3.7 3.7 7.3-8.1" stroke={tick} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ tone = "navy", sub = true }: { tone?: "navy" | "light"; sub?: boolean }) {
  return (
    <Link href="/" className={s.logo} aria-label="Placify home">
      <PlacifyMark size={36} tone={tone} />
      <span>
        <span className={`${s.name} ${tone === "light" ? s.light : ""}`}>Placify</span>
        {sub && <span className={`${s.sub} ${tone === "light" ? s.lightSub : ""}`}>Placement intelligence</span>}
      </span>
    </Link>
  );
}
