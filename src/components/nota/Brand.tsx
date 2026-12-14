import { cn } from "@/lib/utils";

type BrandTone = "navy" | "white" | "cream";

const LOGOS: Record<BrandTone, string> = {
  navy: "/brand/nota-logo-navy.png",
  white: "/brand/nota-logo-white.png",
  cream: "/brand/nota-logo-cream.png",
};

const MARKS: Record<BrandTone, string> = {
  navy: "/brand/nota-mark-navy.png",
  white: "/brand/nota-mark-white.png",
  cream: "/brand/nota-mark-white.png",
};

/**
 * Logo Nota Coachings (symbole + NOTA + COACHINGS).
 * Toujours accompagné de son texte alternatif : c'est le seul endroit où « Nota Coachings »
 * est écrit dans une image sur les écrans qui l'utilisent.
 */
export function BrandLogo({
  tone = "navy",
  className,
  eager = false,
}: {
  tone?: BrandTone;
  className?: string;
  eager?: boolean;
}) {
  return (
    <img
      src={LOGOS[tone]}
      alt="Nota Coachings"
      width={858}
      height={668}
      draggable={false}
      decoding="async"
      loading={eager ? "eager" : "lazy"}
      className={cn("h-auto w-40 select-none", className)}
    />
  );
}

/** Symbole seul (l'arche), pour les espaces étroits : barre latérale, en-têtes. */
export function BrandMark({ tone = "navy", className }: { tone?: BrandTone; className?: string }) {
  return (
    <img
      src={MARKS[tone]}
      alt=""
      aria-hidden="true"
      width={554}
      height={274}
      draggable={false}
      decoding="async"
      className={cn("h-auto w-10 select-none", className)}
    />
  );
}
