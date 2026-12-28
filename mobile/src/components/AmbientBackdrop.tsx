import type { ReactNode } from "react";

type Variant = "sky" | "aurora" | "mint" | "sunset";

const PALETTES: Record<Variant, { base: string; blobs: [string, string, string] }> = {
  sky: {
    base: "linear-gradient(135deg, #e3efff 0%, #efeaff 50%, #e0fbf4 100%)",
    blobs: [
      "radial-gradient(circle, rgba(56,150,255,0.52) 0%, rgba(56,150,255,0.2) 48%, rgba(56,150,255,0) 72%)",
      "radial-gradient(circle, rgba(167,139,250,0.5) 0%, rgba(167,139,250,0.2) 48%, rgba(167,139,250,0) 72%)",
      "radial-gradient(circle, rgba(52,211,153,0.46) 0%, rgba(52,211,153,0.18) 48%, rgba(52,211,153,0) 72%)",
    ],
  },
  aurora: {
    base: "linear-gradient(135deg, #f3e8ff 0%, #e0f2fe 52%, #fce7f3 100%)",
    blobs: [
      "radial-gradient(circle, rgba(236,72,153,0.42) 0%, rgba(236,72,153,0.16) 48%, rgba(236,72,153,0) 72%)",
      "radial-gradient(circle, rgba(99,102,241,0.48) 0%, rgba(99,102,241,0.2) 48%, rgba(99,102,241,0) 72%)",
      "radial-gradient(circle, rgba(34,211,238,0.45) 0%, rgba(34,211,238,0.18) 48%, rgba(34,211,238,0) 72%)",
    ],
  },
  mint: {
    base: "linear-gradient(135deg, #e6fbf3 0%, #e0f7ff 55%, #f1f9e4 100%)",
    blobs: [
      "radial-gradient(circle, rgba(16,185,129,0.45) 0%, rgba(16,185,129,0.18) 48%, rgba(16,185,129,0) 72%)",
      "radial-gradient(circle, rgba(6,182,212,0.44) 0%, rgba(6,182,212,0.18) 48%, rgba(6,182,212,0) 72%)",
      "radial-gradient(circle, rgba(132,204,22,0.38) 0%, rgba(132,204,22,0.16) 48%, rgba(132,204,22,0) 72%)",
    ],
  },
  sunset: {
    base: "linear-gradient(135deg, #fff1e6 0%, #ffe4f0 52%, #ece8ff 100%)",
    blobs: [
      "radial-gradient(circle, rgba(251,146,60,0.46) 0%, rgba(251,146,60,0.18) 48%, rgba(251,146,60,0) 72%)",
      "radial-gradient(circle, rgba(244,114,182,0.46) 0%, rgba(244,114,182,0.2) 48%, rgba(244,114,182,0) 72%)",
      "radial-gradient(circle, rgba(129,140,248,0.42) 0%, rgba(129,140,248,0.18) 48%, rgba(129,140,248,0) 72%)",
    ],
  },
};

export function AmbientBackdrop({
  variant = "sky",
  className = "",
  children,
}: {
  variant?: Variant;
  className?: string;
  children?: ReactNode;
}) {
  const p = PALETTES[variant];
  return (
    <div
      className={`aurora-bg-${variant} relative isolate overflow-clip ${className}`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-90 dark:opacity-70">
        <div
          className="aurora-a absolute -left-14 -top-16 size-64 rounded-full"
          style={{ backgroundImage: p.blobs[0] }}
        />
        <div
          className="aurora-b absolute -right-16 top-6 size-72 rounded-full"
          style={{ backgroundImage: p.blobs[1] }}
        />
        <div
          className="aurora-c absolute bottom-[-5rem] left-1/4 size-64 rounded-full"
          style={{ backgroundImage: p.blobs[2] }}
        />
      </div>
      {children}
    </div>
  );
}
