import { test } from "node:test";
import assert from "node:assert/strict";
import { cn } from "./utils";

test("cn keeps a v5 font size next to a text color, and resolves two sizes to the last", () => {
  assert.equal(cn("text-title text-muted-foreground"), "text-title text-muted-foreground");
  assert.equal(cn("text-heading", "text-foreground"), "text-heading text-foreground");
  assert.equal(cn("font-mono text-label text-muted-foreground"), "font-mono text-label text-muted-foreground");
  assert.equal(cn("[&_h3]:text-label [&_h3]:text-muted-foreground"), "[&_h3]:text-label [&_h3]:text-muted-foreground");
  assert.equal(cn("text-display-sm text-foreground"), "text-display-sm text-foreground");
  assert.equal(cn("text-sm", "text-lead"), "text-lead");
  assert.equal(cn("text-display", "text-display-sm"), "text-display-sm");
});

test("cn resolves the v5 motion durations and easings like the built-in ones", () => {
  assert.equal(cn("duration-short", "duration-base"), "duration-base");
  assert.equal(cn("duration-200", "duration-micro"), "duration-micro");
  assert.equal(cn("ease-out", "ease-out-expo"), "ease-out-expo");
  assert.equal(cn("ease-out-expo", "ease-in-out-quart"), "ease-in-out-quart");
});
