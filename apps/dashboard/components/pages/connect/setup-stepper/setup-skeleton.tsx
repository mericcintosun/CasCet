/**
 * The setup's shape while the browser reads the link (the stepper uses useSearchParams, so the server sends this):
 * the step list, a panel and the dark setup, at their real size, so nothing jumps when the form appears.
 */
export function SetupSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="site-grid items-start gap-y-8">
      <div className="col-span-4 min-w-0 md:col-span-6 lg:col-span-7">
        <div className="overflow-hidden rounded-2xl border border-border bg-card lg:grid lg:min-h-[40rem] lg:grid-cols-[12.5rem_minmax(0,1fr)]">
          <div aria-hidden className="flex gap-1 overflow-hidden border-b border-border p-2 lg:flex-col lg:border-b-0 lg:border-r lg:p-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 w-28 shrink-0 animate-pulse rounded-lg bg-muted/70 lg:h-12 lg:w-full" />
            ))}
          </div>
          <div className="space-y-4 p-5 sm:p-7">
            <p className="text-sm text-muted-foreground">{label}</p>
            <div aria-hidden className="space-y-3 pt-4">
              <div className="h-24 animate-pulse rounded-xl bg-muted/60" />
              <div className="h-10 animate-pulse rounded-md bg-muted/60" />
              <div className="h-10 w-2/3 animate-pulse rounded-md bg-muted/60" />
            </div>
          </div>
        </div>
      </div>
      <div aria-hidden className="order-first col-span-4 min-w-0 md:col-span-6 lg:order-none lg:col-span-5">
        <div className="dark stage h-80 rounded-2xl border border-stage-border ring-1 ring-border dark:ring-0" />
      </div>
    </div>
  );
}
