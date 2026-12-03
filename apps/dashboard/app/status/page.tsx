import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert, CircleCheck, CircleDashed, FlaskConical, LoaderCircle, TriangleAlert, type LucideIcon } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  CHECK_INFO,
  STATUS_GATEWAY_URL,
  STATUS_TTL_MS,
  getStatus,
  type CheckState,
  type OverallState,
  type StatusReport,
} from "@/lib/status";
import { cn } from "@/lib/utils";

// Checked when the page is asked for, never at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/status" },
  title: "Status",
  description:
    "Live status of CasCet's public testnet gateway: the paid-tool list, the MCP endpoint, the x402 paywall and the tool server behind it.",
};

const REFRESH_SECONDS = 60;

const OVERALL: Record<OverallState, { title: string; text: string; icon: LucideIcon; tone: string }> = {
  operational: {
    title: "All checks pass",
    text: "The public test gateway lists its paid tools, answers MCP, asks for payment and reaches its tool server.",
    icon: CircleCheck,
    tone: "border-success/40 bg-success/5 text-success",
  },
  degraded: {
    title: "Some checks fail",
    text: "The gateway answers, but at least one check below did not pass.",
    icon: TriangleAlert,
    tone: "border-warning/40 bg-warning/5 text-warning",
  },
  down: {
    title: "The gateway is not answering",
    text: "None of the checks below got a valid answer.",
    icon: CircleAlert,
    tone: "border-destructive/40 bg-destructive/5 text-destructive",
  },
};

const STATE: Record<CheckState, { label: string; variant: "success" | "destructive" | "secondary"; icon: LucideIcon }> = {
  up: { label: "passing", variant: "success", icon: CircleCheck },
  down: { label: "failing", variant: "destructive", icon: CircleAlert },
  skipped: { label: "not checked", variant: "secondary", icon: CircleDashed },
};

const checkedAtFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" });

export default function StatusPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <AutoRefresh seconds={REFRESH_SECONDS} />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Service status</h1>
            <Badge variant="warning" className="gap-1">
              <FlaskConical className="h-3 w-3" aria-hidden /> Casper Testnet
            </Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Live checks of CasCet&apos;s public test gateway,{" "}
            <span className="break-all font-mono text-xs text-foreground">{new URL(STATUS_GATEWAY_URL).host}</span>. It sells
            Casper DeFi data tools for test tokens, so anyone can try a paid MCP call end to end.
          </p>
        </div>

        <Suspense fallback={<Checking />}>
          <Report />
        </Suspense>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              <h2>How this page works</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-primary/60">
              <li>
                The checks run from this website when the page is opened, at most once every {STATUS_TTL_MS / 1000} seconds, and
                the page refreshes itself every minute.
              </li>
              <li>No check pays for a tool or runs one. The paywall check sends an unpaid call and expects it to be refused.</li>
              <li>It shows the state now. It does not keep a history, so it cannot tell you about yesterday.</li>
              <li>
                The same report is available as JSON at{" "}
                <Link href="/api/status" className="font-mono text-xs text-primary underline-offset-4 hover:underline">
                  /api/status
                </Link>
                .
              </li>
            </ul>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function Checking() {
  return (
    <Card aria-busy="true">
      <CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
        Checking the gateway…
      </CardContent>
    </Card>
  );
}

async function Report() {
  const report = await getStatus();
  const overall = OVERALL[report.overall];
  const OverallIcon = overall.icon;
  return (
    <>
      <Card className={cn("border", overall.tone)}>
        <CardContent className="flex items-start gap-4 p-5 sm:p-6">
          <OverallIcon className="mt-0.5 h-7 w-7 shrink-0" aria-hidden />
          <div className="min-w-0">
            <p className="text-lg font-semibold leading-tight" role="status">
              {overall.title}
            </p>
            <p className="mt-1 text-sm text-foreground">{overall.text}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Checked <time dateTime={report.checkedAt}>{checkedAtFormat.format(new Date(report.checkedAt))} UTC</time>
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            <h2>Checks</h2>
          </CardTitle>
          <CardDescription>What was asked, and what came back.</CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          <Table>
            <caption className="sr-only">The four checks of the public test gateway, with result and response time</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Check</TableHead>
                <TableHead scope="col">Result</TableHead>
                <TableHead scope="col" className="text-right">
                  Response time
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.checks.map((check) => {
                const info = CHECK_INFO[check.id];
                const state = STATE[check.state];
                const StateIcon = state.icon;
                return (
                  <TableRow key={check.id}>
                    <TableCell className="min-w-0 align-top">
                      <div className="font-medium">{info.label}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{info.meaning}</div>
                      <div className="mt-1 font-mono text-[11px] text-muted-foreground">{info.request}</div>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={state.variant} className="gap-1 whitespace-nowrap">
                        <StateIcon className="h-3 w-3" aria-hidden /> {state.label}
                      </Badge>
                      <div className="mt-1.5 max-w-[16rem] text-xs text-muted-foreground">{check.detail}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right align-top tabular-nums text-muted-foreground">
                      {check.latencyMs === null ? "—" : `${check.latencyMs} ms`}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Facts report={report} />
      <TryIt report={report} />
    </>
  );
}

function Facts({ report }: { report: StatusReport }) {
  const { facts } = report;
  const networks = facts.networks.map((n) => (n === "casper:casper-test" ? "Casper Testnet" : n === "casper:casper" ? "Casper Mainnet" : n));
  const tiles = [
    { label: "Gateway version", value: facts.gatewayVersion ?? "—" },
    { label: "Paid tools", value: facts.paidTools === null ? "—" : String(facts.paidTools) },
    { label: "Accepts", value: facts.tokens.length > 0 ? facts.tokens.join(", ") : "—" },
    { label: "Settles on", value: networks.length > 0 ? networks.join(", ") : "—" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {tiles.map((tile) => (
        <Card key={tile.label} className="min-w-0">
          <CardContent className="p-4 sm:p-5">
            <dt className="text-xs text-muted-foreground">{tile.label}</dt>
            <dd className="mt-1 break-words text-lg font-semibold leading-tight">{tile.value}</dd>
          </CardContent>
        </Card>
      ))}
    </dl>
  );
}

function TryIt({ report }: { report: StatusReport }) {
  const commands = [
    { what: "List the paid tools and their prices", code: `curl -s ${report.gateway}/.well-known/x402.json` },
    ...(report.facts.paidToolPath
      ? [
          {
            what: "Call a paid tool without paying: prints 402",
            code: `curl -s -o /dev/null -w "%{http_code}\\n" -X POST ${report.gateway}${report.facts.paidToolPath} -H "content-type: application/json" -d "{}"`,
          },
        ]
      : []),
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <h2>Check it yourself</h2>
        </CardTitle>
        <CardDescription>
          The same requests from your own terminal. To pay for a call, set up a buyer on the{" "}
          <Link href="/connect" className="text-primary underline-offset-4 hover:underline">
            Connect page
          </Link>
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {commands.map((command) => (
          <div key={command.what} className="min-w-0">
            <p className="mb-1.5 text-sm text-muted-foreground">{command.what}</p>
            <div className="flex items-start gap-2">
              <pre className="min-w-0 flex-1 overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
                <code>{command.code}</code>
              </pre>
              <CopyButton text={command.code} className="shrink-0" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
