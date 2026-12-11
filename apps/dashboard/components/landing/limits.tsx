import Link from "next/link";
import { ArrowRight, Coins, Gauge, KeyRound, UserCheck, Wallet } from "lucide-react";
import { SectionHeading } from "@/components/landing/section-heading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EXAMPLE_NETWORK_LABEL } from "@/lib/home-content";
import { SET_LIMITS_HREF, SET_LIMITS_LABEL } from "@/lib/site";

/**
 * The four limits `cascet connect` requires before it starts
 * (packages/cli/src/connect-config.ts) and checks before it signs
 * (packages/client/src/policy.ts), with the setting that holds each one.
 */
const LIMITS = [
  {
    icon: UserCheck,
    title: "Who it may pay",
    setting: "CASCET_ALLOWED_PAYTO",
    body: "A list of seller accounts. A payment request that names anyone else is refused.",
  },
  {
    icon: Coins,
    title: "In which token",
    setting: "CASCET_ALLOWED_ASSETS",
    body: "A list of tokens. A request to pay in any other token is refused.",
  },
  {
    icon: Gauge,
    title: "How much per call",
    setting: "CASCET_MAX_PER_CALL",
    body: "The most a single tool call may cost. A higher price is refused.",
  },
  {
    icon: Wallet,
    title: "How much per session",
    setting: "CASCET_MAX_SESSION",
    body: "The total the agent may spend per token while the bridge runs. Once it is used up, every further payment is refused.",
  },
];

/** Section 2: the four limits, what the agent gets back when one fails, where the limits live, and what they protect against. */
export function LimitsSection() {
  return (
    <section id="limits" aria-labelledby="limits-title">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading id="limits-title" eyebrow="Spending limits" title="Four limits, checked before every payment">
          <p>
            <code className="font-mono text-[0.95em] text-foreground">cascet connect</code>, a small bridge that runs on your
            machine, sits between your agent and the paid tools it calls. When a tool asks for payment, the bridge checks the
            request against your rules first. If one rule fails it does not sign, and the agent gets an error instead of a charge.
          </p>
        </SectionHeading>

        <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LIMITS.map((limit) => (
            <li key={limit.setting} className="min-w-0">
              <Card className="h-full">
                <CardHeader>
                  <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
                    <limit.icon className="h-[18px] w-[18px]" aria-hidden />
                  </span>
                  <CardTitle className="text-base">
                    <h3>{limit.title}</h3>
                  </CardTitle>
                  <CardDescription className="break-all font-mono text-xs">{limit.setting}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">{limit.body}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <RefusalCard />
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="text-base">
                <h3>Where these limits live</h3>
              </CardTitle>
              <CardDescription>What they do, and what they do not do yet.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm leading-relaxed text-muted-foreground">
                {[
                  <>The bridge will not start without all four, unless you switch them off on purpose with a flag.</>,
                  <>
                    They are enforced by the bridge on your machine, before it signs.{" "}
                    <span className="text-foreground">A contract does not enforce them yet.</span>
                  </>,
                  <>
                    The session total counts every payment the bridge has signed since it started. It starts again when the
                    bridge restarts.
                  </>,
                  <>
                    The hard ceiling is the balance of the key you give the agent, so{" "}
                    <span className="text-foreground">fund it with only what you are willing to spend</span>.
                  </>,
                  <>
                    Also built in: it pays on {EXAMPLE_NETWORK_LABEL} only until you add mainnet, refuses a payment authorization that
                    would stay valid for more than 15 minutes, and refuses a tool whose definition changed since you first used
                    it.
                  </>,
                ].map((item, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <Button asChild variant="outline" size="sm" className="mt-6">
                <Link href={SET_LIMITS_HREF}>
                  {SET_LIMITS_LABEL}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="mt-6 flex gap-3 rounded-lg border border-border bg-card p-4 text-sm leading-relaxed sm:p-5">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <p className="text-muted-foreground">
            <span className="text-foreground">
              They stop a seller that asks for more, a tool that changed after you approved it, and a runaway loop.
            </span>{" "}
            They cannot protect a key your agent can read, so keep the key file outside your projects.
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * What the agent gets back when a price is over the per-call limit: the
 * bridge's real refusal text (packages/client/src/policy.ts, "price … exceeds
 * the per-call budget …", prefixed "payment refused:" by paying-fetch.ts).
 */
function RefusalCard() {
  return (
    <Card className="h-full min-w-0 overflow-hidden">
      <p className="border-b border-border px-5 py-3 text-xs text-muted-foreground">A price above your limit</p>
      <pre className="whitespace-pre-wrap break-words p-5 font-mono text-[13px] leading-relaxed text-foreground">
        <code>
          <span className="text-muted-foreground"># your rules (1000000000 = 1 token)</span>
          {"\n"}CASCET_MAX_PER_CALL=<span className="text-primary">1000000000</span>
          {"\n"}CASCET_MAX_SESSION=<span className="text-primary">5000000000</span>
          {"\n\n"}
          <span className="text-muted-foreground"># a tool asks for 2 tokens</span>
          {"\n"}
          <span className="text-warning">← 402 Payment Required</span>
          <span className="text-muted-foreground"> · amount: 2000000000</span>
          {"\n\n"}
          <span className="text-destructive">✗ payment refused:</span> price 2000000000 exceeds the per-call budget 1000000000
          {"\n\n"}
          <span className="text-success">✓ nothing was signed</span>
          <span className="text-muted-foreground"> · nothing left the wallet</span>
        </code>
      </pre>
    </Card>
  );
}
