import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { CopyCode } from "@/components/connect/copy-code";
import { SmartLink } from "@/components/links";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DEFAULT_KEY_PATH, KEYGEN_COMMAND } from "@/lib/connect-config";
import { MAINNET_PLANNED_TEXT, TEST_TOKENS_LABEL, TEST_TOKENS_NOTE, TEST_TOKENS_URL } from "@/lib/site";

/** "Before you start" on /connect: the agent's own key, its funding, and where to keep it. */
export function BeforeYouStart() {
  return (
    <section aria-labelledby="before-title" className="space-y-4">
      <h2 id="before-title" className="text-xl font-semibold tracking-tight">
        Before you start
      </h2>
      <ol className="space-y-4">
        <Step n={1} id="step-key" title="Make a key just for your agent">
          <p>
            This command makes a new key and saves it as <code className="font-mono text-xs">{DEFAULT_KEY_PATH}</code>, readable
            only by you. It never overwrites a key that is already there, and it prints the key&apos;s public key.
          </p>
          <CopyCode code={KEYGEN_COMMAND} label="the key command" />
          <p className="text-xs">It needs Node.js, which npx needs anyway. macOS and Linux; on Windows use WSL.</p>
        </Step>

        <Step n={2} id="step-fund" title="Fund it with only what you are willing to spend">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              On testnet, ask for test tokens for the public key that step 1 printed. Test tokens have no value. You need none to
              see your first limit refuse a payment.
            </li>
            <li>{MAINNET_PLANNED_TEXT}, paid in official Wrapped CSPR.</li>
            <li>The key needs no CSPR for network fees.</li>
          </ul>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button asChild variant="outline" size="sm">
              <SmartLink href={TEST_TOKENS_URL} aria-describedby="test-tokens-note">
                {TEST_TOKENS_LABEL}
              </SmartLink>
            </Button>
            <p id="test-tokens-note" className="text-xs">
              {TEST_TOKENS_NOTE}
            </p>
          </div>
        </Step>

        <Step n={3} id="step-keep" title="Keep the key away from your agent">
          <p>
            Keep the key file outside every project folder, as <code className="font-mono text-xs">~/.cascet</code> is, so the
            files your agent works with never include it. The bridge reads the key; your agent never needs to.
          </p>
          <Alert variant="warning" role="note">
            <ShieldAlert aria-hidden />
            <AlertDescription className="font-medium">The bridge cannot protect a key your agent can read.</AlertDescription>
          </Alert>
        </Step>
      </ol>
    </section>
  );
}

function Step({ n, id, title, children }: { n: number; id: string; title: string; children: ReactNode }) {
  return (
    <li>
      <Card>
        <CardHeader className="flex-row items-center gap-3 space-y-0 p-4 sm:p-6 sm:pb-4">
          <span
            aria-hidden
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
          >
            {n}
          </span>
          <h3 id={id} className="text-base font-semibold leading-snug">
            <span className="sr-only">Step {n}: </span>
            {title}
          </h3>
        </CardHeader>
        <CardContent className="space-y-3 p-4 pt-0 text-sm text-muted-foreground sm:p-6 sm:pt-0">{children}</CardContent>
      </Card>
    </li>
  );
}
