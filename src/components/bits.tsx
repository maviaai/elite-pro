import type { Tone } from "@/lib/universe";

const TONE: Record<Tone, string> = {
  gold: "bg-gold text-ink",
  red: "bg-down text-bg",
  teal: "bg-teal text-bg",
  green: "bg-up text-bg",
  blue: "bg-accent text-bg",
  ink: "bg-ink text-bg",
};

export function Badge({ text, tone }: { text: string; tone: string }) {
  const toneKey = (tone in TONE ? tone : "ink") as Tone;
  return (
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-semibold ${TONE[toneKey]}`}>
      {text}
    </span>
  );
}

export const fieldClass =
  "h-12 w-full rounded-2xl bg-field px-4 text-base text-fg outline-none placeholder:text-muted";

export function PageTitle({ children }: { children: string }) {
  return <h1 className="text-3xl font-semibold tracking-tight">{children}</h1>;
}
