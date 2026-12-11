import { KeyRound } from "lucide-react";
import { SectionHeading } from "@/components/landing/section-heading";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EXAMPLE_NETWORK_LABEL, EXAMPLE_TOOL, EXAMPLE_TOOL_PRICE_RAW, PRESET_LIMITS_RAW, PRESET_PER_CALL } from "@/lib/home-content";
import { TOKEN_LABELS } from "@/lib/gateways";

/**
 * The four limits `cascet connect` requires before it starts
 * (packages/cli/src/connect-config.ts) and checks before it signs
 * (packages/client/src/policy.ts), with the setting that holds each one.
 */
const LIMITS = [
  {
    title: "Who it may pay",
    setting: "CASCET_ALLOWED_PAYTO",
    body: "A list of seller accounts. A payment request that names anyone else is refused.",
  },
  {
    title: "In which token",
    setting: "CASCET_ALLOWED_ASSETS",
    body: "A list of tokens. A request to pay in any other token is refused.",
  },
  {
    title: "How much per call",
    setting: "CASCET_MAX_PER_CALL",
    body: "The most a single tool call may cost. A higher price is refused.",
  },
  {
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

        {/* One card, one row per limit; the 1px gaps over the border colour draw the lines between them. */}
        <Card className="mt-12 overflow-hidden">
          <ul className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
            {LIMITS.map((limit) => (
              <li key={limit.setting} className="min-w-0 bg-card p-4 sm:p-5">
                <h3 className="text-base font-semibold leading-snug">{limit.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{limit.body}</p>
                <p className="mt-2 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{limit.setting}</p>
              </li>
            ))}
          </ul>
        </Card>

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
 * The first call of "Try it on testnet", in the bridge's raw units: the
 * /connect preset's limits, the example tool's price, and the bridge's reason
 * for refusing it (packages/client/src/policy.ts). The gateway also offers
 * CasCet's test token, which the preset does not allow, so the bridge's full
 * message gives that reason too; the line under the block says so.
 */
function RefusalCard() {
  return (
    <Card className="h-full min-w-0 overflow-hidden">
      <p className="border-b border-border px-5 py-3 text-xs text-muted-foreground">A price above your limit</p>
      <pre className="whitespace-pre-wrap p-5 font-mono text-[13px] leading-relaxed text-foreground [overflow-wrap:anywhere]">
        <code>
          <span className="text-muted-foreground">
            # your rules ({PRESET_LIMITS_RAW.perCall} = {PRESET_PER_CALL} test WCSPR)
          </span>
          {"\n"}CASCET_MAX_PER_CALL=<span className="text-primary">{PRESET_LIMITS_RAW.perCall}</span>
          {"\n"}CASCET_MAX_SESSION=<span className="text-primary">{PRESET_LIMITS_RAW.perSession}</span>
          {"\n\n"}
          <span className="text-muted-foreground">
            # {EXAMPLE_TOOL.id} asks {EXAMPLE_TOOL.price} test WCSPR
          </span>
          {"\n"}
          <span className="text-warning">← 402 Payment Required</span>
          <span className="text-muted-foreground"> · amount: {EXAMPLE_TOOL_PRICE_RAW}</span>
          {"\n\n"}
          <span className="text-destructive">✗ refused:</span> price {EXAMPLE_TOOL_PRICE_RAW} exceeds the per-call budget {PRESET_LIMITS_RAW.perCall}
          {"\n\n"}
          <span className="text-success">✓ nothing was signed</span>
          <span className="text-muted-foreground"> · nothing left the wallet</span>
        </code>
      </pre>
      <p className="border-t border-border px-5 py-3 text-xs leading-relaxed text-muted-foreground">
        The gateway also accepts {TOKEN_LABELS.cx402}, which these rules do not allow, so the bridge refuses that too.
      </p>
    </Card>
  );
}
