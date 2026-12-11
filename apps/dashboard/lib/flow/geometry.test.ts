import { test } from "node:test";
import assert from "node:assert/strict";
import { FLOW_LAYOUTS, FLOW_NODES, fractionOf, pathLength, pct, toPathD, type FlowLayout, type Point } from "./geometry";
import { FLOW_BEAM_IDS, FLOW_LIMITS } from "./timeline";

const layouts = Object.values(FLOW_LAYOUTS);
const same = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;
const inside = (layout: FlowLayout, p: Point, where: string) =>
  assert.ok(p.x >= 0 && p.x <= layout.width && p.y >= 0 && p.y <= layout.height, `${layout.orientation} ${where} (${p.x}, ${p.y})`);

test("path helpers: d strings, lengths and places along a path", () => {
  const path = [{ x: 0, y: 0 }, { x: 0, y: 30 }, { x: 40, y: 30 }];
  assert.equal(toPathD(path), "M0 0 L0 30 L40 30");
  assert.equal(pathLength(path), 70);
  assert.equal(fractionOf(path, { x: 0, y: 30 }), 30 / 70);
  assert.equal(fractionOf(path, { x: 20, y: 30 }), 50 / 70);
  assert.ok(Number.isNaN(fractionOf(path, { x: 20, y: 10 })), "off the path");
  assert.deepEqual(pct({ width: 800, height: 400 }, { x: 200, y: 100 }), { left: "25%", top: "25%" });
});

test("each beam runs between the parts the story names", () => {
  for (const layout of layouts) {
    const { nodes, paths, rail } = layout;
    const ends = (id: (typeof FLOW_BEAM_IDS)[number]) => [paths[id][0]!, paths[id].at(-1)!] as const;
    assert.ok(same(ends("request")[0], nodes.agent.at) && same(ends("request")[1], nodes.tool.at), `${layout.orientation} request`);
    assert.ok(same(ends("price")[0], nodes.tool.at) && same(ends("price")[1], nodes.cascet.at), `${layout.orientation} price`);
    assert.ok(same(ends("payment")[0], nodes.cascet.at) && same(ends("payment")[1], nodes.tool.at), `${layout.orientation} payment`);
    assert.ok(same(ends("error")[0], nodes.cascet.at) && same(ends("error")[1], nodes.agent.at), `${layout.orientation} error`);
    const [from, to] = ends("settle");
    assert.ok(same(from, nodes.tool.at), `${layout.orientation} the payment drops from the tool`);
    assert.equal(to.y, rail.y, `${layout.orientation} it lands on the rail`);
    assert.equal(to.x, rail.blocks[rail.settleAt], `${layout.orientation} it lands on a block`);
  }
});

test("the four rings stand on the lane between CasCet and the tool, in check order", () => {
  for (const layout of layouts) {
    assert.equal(layout.rings.length, FLOW_LIMITS.length);
    assert.equal(layout.readout.rows.length, FLOW_LIMITS.length);
    const places = layout.rings.map((ring) => fractionOf(layout.paths.payment, ring));
    for (const [i, place] of places.entries()) {
      assert.ok(place > 0 && place < 1, `${layout.orientation} ring ${i} at ${place}`);
      if (i > 0) assert.ok(place > places[i - 1]!, `${layout.orientation} ring ${i} after ring ${i - 1}`);
    }
  }
});

test("CasCet's outline holds its glyph, the four rings and the checklist, and leaves the tool outside", () => {
  for (const layout of layouts) {
    const box = layout.cascetBox;
    const cascet = layout.nodes.cascet.at;
    const within = (p: Point) => p.x > box.x && p.x < box.x + box.width && p.y >= cascet.y && p.y < box.bottom;
    assert.ok(within(cascet), `${layout.orientation} glyph`);
    // The top sits above the glyph's top edge (20px from its centre).
    assert.ok(box.topPx > 20, `${layout.orientation} top`);
    layout.rings.forEach((ring, i) => assert.ok(within(ring), `${layout.orientation} ring ${i}`));
    layout.readout.rows.forEach((row, i) => assert.ok(within(row), `${layout.orientation} checklist ${i}`));
    assert.ok(!within(layout.nodes.tool.at), `${layout.orientation} tool`);
    assert.ok(box.x >= 0 && box.x + box.width <= layout.width && box.bottom <= layout.height, `${layout.orientation} in the drawing`);
  }
});

test("every part of both drawings is inside the viewBox", () => {
  for (const layout of layouts) {
    for (const node of FLOW_NODES) inside(layout, layout.nodes[node].at, node);
    for (const id of FLOW_BEAM_IDS) layout.paths[id].forEach((p, i) => inside(layout, p, `${id}[${i}]`));
    layout.rings.forEach((p, i) => inside(layout, p, `ring ${i}`));
    layout.readout.rows.forEach((p, i) => inside(layout, p, `readout ${i}`));
    inside(layout, layout.rail.label.at, "rail label");
    for (const x of layout.rail.blocks) assert.ok(x > layout.rail.from && x < layout.rail.to, `${layout.orientation} block ${x}`);
    assert.ok(layout.rail.settleAt >= 0);
  }
});

test("the drawings face the way their names say", () => {
  assert.equal(FLOW_LAYOUTS.wide.orientation, "wide");
  assert.ok(FLOW_LAYOUTS.wide.width > FLOW_LAYOUTS.wide.height);
  assert.equal(FLOW_LAYOUTS.tall.orientation, "tall");
  assert.ok(FLOW_LAYOUTS.tall.height > FLOW_LAYOUTS.tall.width);
});
