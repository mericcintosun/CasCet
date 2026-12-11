import { test } from "node:test";
import assert from "node:assert/strict";
import { DURATION, EASE, MAX_STAGGERED, SPRING, STAGGER, staggerDelay } from "./tokens";
import { easeOutExpo, interpolate, tween, tweenValueAt } from "./tween";

test("easeOutExpo starts at 0, ends at 1 and only rises", () => {
  assert.equal(easeOutExpo(0), 0);
  assert.equal(easeOutExpo(1), 1);
  assert.equal(easeOutExpo(-1), 0);
  assert.equal(easeOutExpo(2), 1);
  let last = 0;
  for (let i = 1; i <= 100; i++) {
    const v = easeOutExpo(i / 100);
    assert.ok(v >= last, `not monotonic at ${i}`);
    last = v;
  }
  // Most of the way there early: the counter reads as "fast, then settles".
  assert.ok(easeOutExpo(0.3) > 0.85);
});

test("interpolate clamps its progress", () => {
  assert.equal(interpolate(10, 20, 0.5), 15);
  assert.equal(interpolate(10, 20, -1), 10);
  assert.equal(interpolate(10, 20, 3), 20);
  assert.equal(interpolate(20, 10, 0.25), 17.5);
});

test("tweenValueAt lands exactly on the target and never overshoots", () => {
  assert.equal(tweenValueAt(0, 60, 0, 900), 0);
  assert.equal(tweenValueAt(0, 60, 900, 900), 60);
  assert.equal(tweenValueAt(0, 60, 5000, 900), 60);
  assert.equal(tweenValueAt(5, 60, 10, 0), 60, "a zero duration jumps");
  for (let ms = 0; ms <= 900; ms += 30) {
    const v = tweenValueAt(12, 4.15, ms, 900);
    assert.ok(v <= 12 && v >= 4.15, `${v} at ${ms}ms`);
  }
});

test("tween without animation frames (server, tests) writes the final value at once", () => {
  const seen: number[] = [];
  let done = false;
  const stop = tween({ from: 0, to: 42, duration: 600, onUpdate: (v) => seen.push(v), onDone: () => (done = true) });
  assert.deepEqual(seen, [42]);
  assert.ok(done);
  stop();
});

test("the motion tokens keep their documented shape", () => {
  assert.deepEqual([...EASE.out], [0.16, 1, 0.3, 1]);
  assert.ok(DURATION.micro < DURATION.short && DURATION.short < DURATION.base && DURATION.base < DURATION.long);
  assert.equal(SPRING.snapBack.type, "spring");
  assert.equal(staggerDelay(0), 0);
  assert.equal(staggerDelay(2), 2 * STAGGER);
  assert.equal(staggerDelay(50), (MAX_STAGGERED - 1) * STAGGER, "the delay stops growing");
  assert.ok(Math.abs(staggerDelay(1, 0.1, 0.2) - 0.3) < 1e-9, "base + one step");
});
