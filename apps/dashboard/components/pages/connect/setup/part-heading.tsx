/**
 * The heading of one part of the setup: its number in a small lime-ringed disc, then the title. The three parts
 * are a real sequence (where, how much, copy), so the number carries meaning; it is not announced twice.
 */
export function PartHeading({ n, id, title }: { n: number; id: string; title: string }) {
  return (
    <h3 id={id} tabIndex={-1} className="flex items-center gap-3 text-balance text-heading outline-none">
      <span
        aria-hidden
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-primary/50 font-mono text-xs font-medium tabular-nums text-primary"
      >
        {n}
      </span>
      {title}
    </h3>
  );
}
