/**
 * The setup's shape while the browser reads the link (the setup uses useSearchParams, so the server sends this):
 * the two choices, the box to copy and the details bar, at about their real size, so little moves when the form
 * appears.
 */
export function SetupSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="space-y-6">
      <div className="site-grid items-start gap-y-8">
        <div className="col-span-4 min-w-0 space-y-5 md:col-span-6 lg:col-span-7 lg:pr-6">
          <p className="text-sm text-muted-foreground">{label}</p>
          <div aria-hidden className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="h-[4.5rem] animate-pulse rounded-xl bg-muted/60" />
              <div className="h-[4.5rem] animate-pulse rounded-xl bg-muted/60" />
            </div>
            <div className="h-10 w-2/3 animate-pulse rounded-md bg-muted/60" />
            <div className="grid grid-cols-1 gap-5 pt-12 sm:grid-cols-2">
              <div className="h-11 animate-pulse rounded-md bg-muted/60" />
              <div className="h-11 animate-pulse rounded-md bg-muted/60" />
            </div>
            <div className="h-12 animate-pulse rounded-xl bg-muted/60" />
          </div>
        </div>
        <div aria-hidden className="col-span-4 min-w-0 md:col-span-6 lg:col-span-5">
          <div className="h-[26rem] animate-pulse rounded-2xl border border-border bg-card" />
        </div>
      </div>
      <div aria-hidden className="h-[4.5rem] rounded-2xl border border-border bg-card" />
    </div>
  );
}
