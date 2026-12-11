import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { formatUtcDate, formatUtcDateTime, formatUtcTime } from "./format-date";

test("formatUtcDate gives the day in UTC", () => {
  assert.equal(formatUtcDate("2026-12-11T00:59:13.181Z"), "11 Dec 2026");
  assert.equal(formatUtcDate("2026-12-31T23:59:59Z"), "31 Dec 2026");
  assert.equal(formatUtcDate("2027-01-01T00:00:00+02:00"), "31 Dec 2026");
  assert.equal(formatUtcDate("2027-01-05T23:59:59Z"), "5 Jan 2027");
});

test("formatUtcTime gives hours and minutes in UTC", () => {
  assert.equal(formatUtcTime("2026-12-11T09:05:59Z"), "09:05 UTC");
  assert.equal(formatUtcTime("2026-12-11T23:59:00+02:00"), "21:59 UTC");
  assert.equal(formatUtcTime("2026-12-11T00:00:00.000Z"), "00:00 UTC");
});

test("formatUtcDateTime writes the day and the time the same way on every page", () => {
  assert.equal(formatUtcDateTime("2026-12-11T02:28:41.744Z"), "11 Dec 2026, 02:28 UTC");
  assert.equal(formatUtcDateTime("2026-12-10T22:45:26.198Z"), "10 Dec 2026, 22:45 UTC");
  assert.equal(formatUtcDateTime("2027-01-05T03:07:00+02:00"), "5 Jan 2027, 01:07 UTC");
});

test("Turkish pages get Turkish month names and the same UTC time", () => {
  assert.equal(formatUtcDate("2026-12-11T00:59:13.181Z", "tr"), "11 Ara 2026");
  assert.equal(formatUtcDate("2027-01-05T23:59:59Z", "tr"), "5 Oca 2027");
  assert.equal(formatUtcDate("2026-08-01T12:00:00Z", "tr"), "1 Ağu 2026");
  assert.equal(formatUtcDate("2026-02-01T12:00:00Z", "tr"), "1 Şub 2026");
  assert.equal(formatUtcDateTime("2026-12-11T02:28:41.744Z", "tr"), "11 Ara 2026, 02:28 UTC");
  assert.equal(formatUtcDate("2026-12-11T00:59:13.181Z", "en"), "11 Dec 2026");
});

test("a value that is not a date gives null", () => {
  for (const format of [formatUtcDate, formatUtcTime, formatUtcDateTime]) {
    assert.equal(format("not a date"), null);
    assert.equal(format(""), null);
  }
  assert.equal(formatUtcDate("not a date", "tr"), null);
});

test("no other module of lib/ keeps its own month names", () => {
  const modules = (dir: URL): URL[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (entry.isDirectory()) return modules(new URL(`${entry.name}/`, dir));
      return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [new URL(entry.name, dir)] : [];
    });
  const files = modules(new URL("../", import.meta.url));
  assert.ok(files.length > 40, "the scan found the modules of lib/");
  for (const file of files) {
    if (file.pathname.endsWith("/shared/format-date.ts")) continue;
    assert.ok(!readFileSync(file, "utf8").includes('"Jan", "Feb"'), file.pathname);
  }
});
