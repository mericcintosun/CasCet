import { signAgentRequest, type CloudKeyAlgorithm } from "../cloud-protocol.js";
import { readTextCapped } from "../http.js";

/** Deadline of approval and claim calls, made while a payment waits. */
export const PANEL_FAST_TIMEOUT_MS = 3_000;
/** Deadline of policy and report calls. */
export const PANEL_SLOW_TIMEOUT_MS = 10_000;
/** Largest panel response read. */
export const PANEL_MAX_RESPONSE_BYTES = 256 * 1024;

export interface PanelClientOptions {
  /** Panel base URL (CASCET_TEAM_URL). */
  url: string;
  team: string;
  /** The agent key, read on first use. */
  pem: () => string;
  algorithm: CloudKeyAlgorithm;
  fetch?: typeof fetch;
}

export interface PanelResponse {
  status: number;
  body: unknown;
}

/** Thrown when the panel cannot be reached or answers unreadably. */
export class PanelUnavailableError extends Error {
  override name = "PanelUnavailableError";
}

/**
 * Agent-signed requests to the CasCet team panel (design §4.2, §5): each
 * request carries the agent's signature over method, path, body hash, time and
 * a fresh nonce. No redirects, a deadline per call, capped response size.
 */
export class PanelClient {
  readonly origin: string;
  private readonly base: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: PanelClientOptions) {
    const url = new URL(opts.url);
    this.origin = url.origin;
    this.base = url.pathname.replace(/\/+$/, "");
    this.fetchImpl = opts.fetch ?? fetch;
  }

  async request(method: "GET" | "POST", path: string, body: unknown, timeoutMs: number): Promise<PanelResponse> {
    const fullPath = `${this.base}${path}`;
    const text = body === undefined ? "" : JSON.stringify(body);
    const headers: Record<string, string> = signAgentRequest({
      pem: this.opts.pem(),
      algorithm: this.opts.algorithm,
      origin: this.origin,
      team: this.opts.team,
      method,
      path: fullPath,
      body: text,
    });
    if (body !== undefined) headers["content-type"] = "application/json";
    let response: Response;
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      response = await this.fetchImpl(`${this.origin}${fullPath}`, {
        method,
        headers,
        ...(body !== undefined ? { body: text } : {}),
        redirect: "error",
        signal,
      });
    } catch (err) {
      throw new PanelUnavailableError(`team panel unreachable (${err instanceof Error ? err.message : String(err)})`);
    }
    let raw: string;
    try {
      raw = await readTextCapped(response, PANEL_MAX_RESPONSE_BYTES, "the team panel's response");
    } catch (err) {
      throw new PanelUnavailableError(`team panel response unreadable (${err instanceof Error ? err.message : String(err)})`);
    }
    let parsed: unknown;
    try {
      parsed = raw === "" ? undefined : JSON.parse(raw);
    } catch {
      throw new PanelUnavailableError(`team panel answered ${response.status} with a body that is not JSON`);
    }
    return { status: response.status, body: parsed };
  }

  getPolicy(): Promise<PanelResponse> {
    return this.request("GET", `/v1/agents/me/policy?team=${encodeURIComponent(this.opts.team)}`, undefined, PANEL_SLOW_TIMEOUT_MS);
  }

  openApproval(request: Record<string, string>): Promise<PanelResponse> {
    return this.request("POST", "/v1/agents/me/approvals", { team: this.opts.team, ...request }, PANEL_FAST_TIMEOUT_MS);
  }

  claimGrant(grantId: string): Promise<PanelResponse> {
    const path = `/v1/agents/me/grants/${encodeURIComponent(grantId)}/claim?team=${encodeURIComponent(this.opts.team)}`;
    return this.request("POST", path, {}, PANEL_FAST_TIMEOUT_MS);
  }

  uploadReports(items: unknown[]): Promise<PanelResponse> {
    return this.request("POST", "/v1/agents/me/reports", { team: this.opts.team, items }, PANEL_SLOW_TIMEOUT_MS);
  }

  join(invite: string, label?: string): Promise<PanelResponse> {
    return this.request("POST", "/v1/agents/join", { team: this.opts.team, invite, ...(label ? { label } : {}) }, PANEL_SLOW_TIMEOUT_MS);
  }
}

/** The panel's error message from an `{error:{code,message}}` body, shortened. */
export function panelErrorMessage(response: PanelResponse): string {
  const error = (response.body as { error?: { message?: unknown; code?: unknown } } | undefined)?.error;
  const message = typeof error?.message === "string" ? error.message : typeof error?.code === "string" ? error.code : "";
  return `${response.status}${message ? ` ${message.slice(0, 200).replace(/[\r\n]/g, " ")}` : ""}`;
}
