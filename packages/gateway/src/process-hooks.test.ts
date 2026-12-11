import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { longestPaidCallMs } from "./paywall.js";
import { gatewayProcessHooks, REPEAT_SIGNAL_WINDOW_MS, STOP_SIGNALS, type GatewayProcess, type StopSignal } from "./process-hooks.js";
import type { GatewayOptions } from "./server.js";
import { startHarness, testConfig, type Harness } from "./testing/harness.js";

/** A process stand-in: records exits, and `signal()` runs the listeners like a real signal. */
function fakeProcess() {
  const listeners = new Map<StopSignal, Array<() => void>>();
  const exits: number[] = [];
  const proc: GatewayProcess = {
    on: (signal, listener) => {
      listeners.set(signal, [...(listeners.get(signal) ?? []), listener]);
    },
    exit: code => void exits.push(code),
  };
  const signal = (name: StopSignal): void => {
    for (const listener of listeners.get(name) ?? []) listener();
  };
  return { proc, exits, signal, listeners };
}

/** A gateway stand-in whose close() finishes when the test says so. */
function fakeGateway(drainTimeoutMs = 165_000) {
  let finish!: (ok: boolean) => void;
  let calls = 0;
  const closed = new Promise<void>((resolve, reject) => {
    finish = ok => (ok ? resolve() : reject(new Error("close failed")));
  });
  closed.catch(() => {});
  return {
    gateway: {
      drainTimeoutMs,
      close: () => {
        calls += 1;
        return closed;
      },
    },
    finish,
    closeCalls: () => calls,
  };
}

/** Lines `run` logs, by console method. */
function captureLogs<T>(run: () => T): { result: T; lines: Record<"log" | "warn" | "error", string[]> } {
  const lines = { log: [] as string[], warn: [] as string[], error: [] as string[] };
  const spies = (["log", "warn", "error"] as const).map(method =>
    mock.method(console, method, (_format: unknown, line: unknown) => void lines[method].push(String(line))),
  );
  try {
    return { result: run(), lines };
  } finally {
    for (const spy of spies) spy.mock.restore();
  }
}

const tick = () => new Promise(resolve => setImmediate(resolve));

/** A clock the test moves by hand, in milliseconds. */
function fakeClock(start = 1_000_000) {
  let time = start;
  return { now: () => time, advance: (ms: number) => void (time += ms) };
}

describe("gatewayProcessHooks", () => {
  it("listens to SIGINT and SIGTERM once attached, not before", () => {
    const { proc, listeners } = fakeProcess();
    const hooks = gatewayProcessHooks(proc);
    assert.equal(listeners.size, 0);
    hooks.attach(fakeGateway().gateway);
    assert.deepEqual([...listeners.keys()].sort(), [...STOP_SIGNALS].sort());
    assert.throws(() => hooks.attach(fakeGateway().gateway), /attach\(\) takes one gateway, once/);
  });

  it("drains on the first signal, says for how long, and exits 0 when close() is done", async () => {
    const { proc, exits, signal } = fakeProcess();
    const fake = fakeGateway(164_001);
    const hooks = gatewayProcessHooks(proc);
    hooks.attach(fake.gateway);
    const { lines } = captureLogs(() => signal("SIGTERM"));
    assert.deepEqual(lines.log, [
      "[gateway] SIGTERM: letting calls in flight finish (at most 165 s), then exiting; " +
        "send SIGINT or SIGTERM again, at least 2 s later, to exit now",
    ]);
    assert.equal(fake.closeCalls(), 1);
    await tick();
    assert.deepEqual(exits, [], "it waits for close()");
    fake.finish(true);
    await tick();
    assert.deepEqual(exits, [0]);
  });

  it("exits 1 at once on a second signal sent after the repeat window, while calls are still in flight", async () => {
    const { proc, exits, signal } = fakeProcess();
    const fake = fakeGateway();
    const clock = fakeClock();
    gatewayProcessHooks(proc, { now: clock.now }).attach(fake.gateway);
    captureLogs(() => signal("SIGINT"));
    clock.advance(REPEAT_SIGNAL_WINDOW_MS);
    const { lines } = captureLogs(() => signal("SIGTERM"));
    assert.deepEqual(exits, [1]);
    assert.deepEqual(lines.warn, ["[gateway] SIGTERM while stopping: exiting now, without waiting for calls in flight"]);
    assert.equal(fake.closeCalls(), 1, "close() runs once");
  });

  it("takes a signal repeated within the window as the same stop (npm exec forwards it), and still drains and exits 0", async () => {
    const { proc, exits, signal } = fakeProcess();
    const fake = fakeGateway();
    const clock = fakeClock();
    gatewayProcessHooks(proc, { now: clock.now }).attach(fake.gateway);
    const { lines } = captureLogs(() => {
      // One Ctrl-C under npx: the process group's SIGINT, then npm's copy in the same millisecond.
      signal("SIGINT");
      signal("SIGINT");
      clock.advance(5);
      signal("SIGTERM"); // and one systemd stop of the whole control group, forwarded the same way
      clock.advance(REPEAT_SIGNAL_WINDOW_MS - 10);
      signal("SIGINT");
    });
    assert.deepEqual(exits, [], "still draining");
    assert.equal(lines.log.length, 1, `one stop, announced once: ${lines.log.join(" | ")}`);
    assert.deepEqual(lines.warn, []);
    assert.equal(fake.closeCalls(), 1);
    fake.finish(true);
    await tick();
    assert.deepEqual(exits, [0], "the calls in flight finished");
  });

  it("exits 1 on a signal at the end of the window, after repeats inside it", () => {
    const { proc, exits, signal } = fakeProcess();
    const fake = fakeGateway();
    const clock = fakeClock();
    gatewayProcessHooks(proc, { now: clock.now }).attach(fake.gateway);
    captureLogs(() => {
      signal("SIGTERM");
      signal("SIGTERM");
    });
    assert.deepEqual(exits, []);
    clock.advance(REPEAT_SIGNAL_WINDOW_MS + 1);
    const { lines } = captureLogs(() => signal("SIGTERM"));
    assert.deepEqual(exits, [1]);
    assert.deepEqual(lines.warn, ["[gateway] SIGTERM while stopping: exiting now, without waiting for calls in flight"]);
  });

  it("closes and exits 1 on a fatal upstream error, and a signal then exits at once", async () => {
    const { proc, exits, signal } = fakeProcess();
    const fake = fakeGateway();
    const hooks = gatewayProcessHooks(proc);
    hooks.attach(fake.gateway);
    const { lines } = captureLogs(() => hooks.onFatal(new Error("upstream gone\nforged line")));
    assert.deepEqual(lines.error, ["[gateway] upstream gone forged line; stopping (exit code 1)"]);
    assert.equal(fake.closeCalls(), 1);
    captureLogs(() => signal("SIGTERM"));
    assert.deepEqual(exits, [1], "the signal does not wait for the drain");
    const errors: string[] = [];
    const spy = mock.method(console, "error", (_format: unknown, line: unknown) => void errors.push(String(line)));
    try {
      fake.finish(false);
      await tick();
    } finally {
      spy.mock.restore();
    }
    assert.deepEqual(exits, [1, 1], "a failed close() still exits, with the fatal code");
    assert.deepEqual(errors, ["[gateway] closing failed: close failed"]);
  });

  it("turns a clean stop into exit 1 when the upstream fails while draining", async () => {
    const { proc, exits, signal } = fakeProcess();
    const fake = fakeGateway();
    const hooks = gatewayProcessHooks(proc);
    hooks.attach(fake.gateway);
    captureLogs(() => signal("SIGTERM"));
    captureLogs(() => hooks.onFatal(new Error("upstream gone")));
    assert.equal(fake.closeCalls(), 1);
    fake.finish(true);
    await tick();
    assert.deepEqual(exits, [1]);
  });

  it("acts on a fatal error that came before attach() once the gateway is attached", async () => {
    const { proc, exits } = fakeProcess();
    const fake = fakeGateway();
    const hooks = gatewayProcessHooks(proc);
    captureLogs(() => hooks.onFatal(new Error("upstream gone")));
    assert.equal(fake.closeCalls(), 0);
    hooks.attach(fake.gateway);
    assert.equal(fake.closeCalls(), 1);
    fake.finish(true);
    await tick();
    assert.deepEqual(exits, [1]);
  });
});

describe("the drain bound", () => {
  async function started(gateway: GatewayOptions): Promise<{ h: Harness; lines: string[] }> {
    const lines: string[] = [];
    const spy = mock.method(console, "log", (_format: unknown, line: unknown) => void lines.push(String(line)));
    try {
      return { h: await startHarness({ gateway }), lines };
    } finally {
      spy.mock.restore();
    }
  }

  it("is the longest paid call by default, on the running gateway and in the start-up log", async () => {
    const { h, lines } = await started({});
    try {
      assert.equal(h.gateway.drainTimeoutMs, longestPaidCallMs(testConfig({ facilitator: { url: h.facilitator.url } }), false));
      const seconds = Math.ceil(h.gateway.drainTimeoutMs / 1_000);
      assert.ok(
        lines.includes(`    on shutdown, calls in flight get up to ${seconds} s to finish: give the process supervisor a stop timeout at least that long`),
        lines.join("\n"),
      );
    } finally {
      await h.close();
    }
  });

  it("follows GatewayOptions.drainTimeoutMs", async () => {
    const { h, lines } = await started({ drainTimeoutMs: 12_345 });
    try {
      assert.equal(h.gateway.drainTimeoutMs, 12_345);
      assert.ok(lines.some(line => line.startsWith("    on shutdown, calls in flight get up to 13 s to finish")), lines.join("\n"));
    } finally {
      await h.close();
    }
  });
});
