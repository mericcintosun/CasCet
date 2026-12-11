/**
 * The two drawings of the payment flow diagram (components/pages/home/flow):
 *   wide  a row: agent → CasCet bridge (four rings) → gateway → seller, with Casper's ledger rail underneath and
 *         the facilitator between the gateway and the rail.
 *   tall  the same story in a column for narrow screens: down from the agent through the bridge to the gateway,
 *         where the payment turns right to the seller and the settlement keeps going down to Casper.
 * Coordinates are viewBox units. The component draws tracks, beams and rings in an SVG with this viewBox and
 * places the HTML parts (node buttons, labels, the limits readout, the price chip) with pct() on a box of the
 * same aspect ratio. Beam paths are point lists (straight lines), so their lengths and the places along them are
 * exact: the gateway sits at GATEWAY_AT of the payment's path in both drawings, which the timeline relies on.
 */
import { GATEWAY_AT, type FlowBeamId } from "./timeline";

export type FlowOrientation = "wide" | "tall";

export interface Point {
  x: number;
  y: number;
}

export const FLOW_NODES = ["agent", "bridge", "gateway", "seller", "facilitator"] as const;
export type FlowNodeId = (typeof FLOW_NODES)[number];

/** Where a node's label sits around its glyph. above-start / above-end: above it, from its left / right edge. */
export type LabelSide = "top" | "bottom" | "right" | "above-start" | "above-end";
export type Align = "start" | "center" | "end";

/**
 * The bridge's outline. Its sides and bottom are viewBox units; its top sits `topPx` CSS pixels above the centre
 * of the bridge's glyph, so the bridge's label (placed in pixels from the glyph) keeps its place against it at
 * every scale: on the line like a legend in the wide drawing, under it in the tall one.
 */
export interface BridgeBox {
  x: number;
  width: number;
  bottom: number;
  topPx: number;
}

export interface FlowLayout {
  orientation: FlowOrientation;
  /** The viewBox (and the aspect ratio of the HTML box). */
  width: number;
  height: number;
  /** Where each node's glyph is centred, and where its label goes. */
  nodes: Readonly<Record<FlowNodeId, { at: Point; label: LabelSide }>>;
  /** Centres of the four limit rings, in check order (payTo, asset, perCall, perSession). */
  rings: readonly Point[];
  /** Half-axes of a ring: it stands across the lane, so a pulse passes through it. */
  ringRadii: { rx: number; ry: number };
  /** The axis the lane runs along at the rings (a refusing ring jolts along it). */
  laneAxis: "x" | "y";
  /** The dashed outline of the bridge: the program on the visitor's computer. */
  bridgeBox: BridgeBox;
  /** One row of the limits readout per ring: its anchor, its alignment and its width (viewBox units). */
  readout: { rows: readonly Point[]; align: Align; width: number };
  /** The price the gateway's 402 names: a chip beside a node's glyph, placed in CSS pixels like a label. */
  priceChip: { node: FlowNodeId; side: "top" | "right" };
  /** Casper's ledger: a rail of blocks; the settlement lands on blocks[settleAt]. The label is the Casper node. */
  rail: { y: number; from: number; to: number; blocks: readonly number[]; settleAt: number; label: { at: Point; align: Align } };
  /** Quiet base lines, drawn always (the lane and the settlement's way down). */
  tracks: readonly (readonly Point[])[];
  /** The path of each beam (lib/flow/timeline.ts FLOW_BEAMS). */
  paths: Readonly<Record<FlowBeamId, readonly Point[]>>;
}

/** "M64 112 L540 112": an SVG path through the points. */
export function toPathD(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${round(p.x)} ${round(p.y)}`).join(" ");
}

const round = (n: number) => Math.round(n * 100) / 100;

/** The length of a polyline. */
export function pathLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  return total;
}

/** How far along the polyline (0..1) a point on it lies; NaN when it is not on it (within `tolerance` units). */
export function fractionOf(points: readonly Point[], target: Point, tolerance = 0.5): number {
  const total = pathLength(points);
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const t = length === 0 ? 0 : ((target.x - a.x) * (b.x - a.x) + (target.y - a.y) * (b.y - a.y)) / (length * length);
    if (t >= 0 && t <= 1) {
      const onX = a.x + t * (b.x - a.x);
      const onY = a.y + t * (b.y - a.y);
      if (Math.hypot(onX - target.x, onY - target.y) <= tolerance) return (walked + t * length) / total;
    }
    walked += length;
  }
  return Number.NaN;
}

/** The left/top of a point as percentages of the drawing, for an absolutely placed HTML part. */
export function pct(layout: Pick<FlowLayout, "width" | "height">, point: Point): { left: string; top: string } {
  return { left: `${round((point.x / layout.width) * 100)}%`, top: `${round((point.y / layout.height) * 100)}%` };
}

/** Block centres every `step` units from `anchor` (included) both ways, within [from + margin, to - margin]. */
function blocksAround(anchor: number, from: number, to: number, step: number, margin: number): number[] {
  const first = anchor - Math.floor((anchor - from - margin) / step) * step;
  const out: number[] = [];
  for (let x = first; x <= to - margin; x += step) out.push(round(x));
  return out;
}

/** The seller's distance from the bridge along the payment's path, so the gateway sits at GATEWAY_AT of it. */
const paymentLength = (bridgeToGateway: number) => bridgeToGateway / GATEWAY_AT;

function wide(): FlowLayout {
  const lane = 64;
  const agent = { x: 84, y: lane };
  const bridge = { x: 228, y: lane };
  const gateway = { x: 560, y: lane };
  // At 716: as far from the right side as the agent is from the left.
  const seller = { x: bridge.x + paymentLength(gateway.x - bridge.x), y: lane };
  const facilitator = { x: gateway.x, y: 176 };
  const railY = 248;
  const rail = { from: 28, to: 772 };
  const blocks = blocksAround(gateway.x, rail.from, rail.to, 24, 14);
  const ringXs = [288, 324, 360, 396];
  const rows = [112, 134, 156, 178];
  // The readout spans the bridge's outline with the inset of the bridge's glyph (its left edge, at the drawing's
  // usual scale) on both sides; the label starts at that edge, on the outline's top line (36px = the label's
  // middle above the glyph's centre: 20px half glyph, 8px gap, 8px half line).
  const box = { x: 176, width: 288 };
  const inset = bridge.x - 23 - box.x;
  return {
    orientation: "wide",
    width: 800,
    height: railY + 16,
    nodes: {
      agent: { at: agent, label: "bottom" },
      bridge: { at: bridge, label: "above-start" },
      gateway: { at: gateway, label: "bottom" },
      seller: { at: seller, label: "bottom" },
      facilitator: { at: facilitator, label: "right" },
    },
    rings: ringXs.map((x) => ({ x, y: lane })),
    ringRadii: { rx: 5, ry: 19 },
    laneAxis: "x",
    bridgeBox: { ...box, bottom: rows.at(-1)! + 24, topPx: 36 },
    readout: { rows: rows.map((y) => ({ x: box.x + box.width / 2, y })), align: "center", width: box.width - 2 * inset },
    priceChip: { node: "gateway", side: "top" },
    rail: { y: railY, ...rail, blocks, settleAt: blocks.indexOf(gateway.x), label: { at: { x: rail.from, y: railY - 18 }, align: "start" } },
    tracks: [
      [agent, seller],
      [gateway, { x: gateway.x, y: railY }],
    ],
    paths: {
      request: [agent, gateway],
      price: [gateway, bridge],
      payment: [bridge, seller],
      settle: [gateway, { x: gateway.x, y: railY }],
      error: [bridge, agent],
    },
  };
}

function tall(): FlowLayout {
  const lane = 48;
  const agent = { x: lane, y: 40 };
  const bridge = { x: lane, y: 124 };
  const gateway = { x: lane, y: 400 };
  const seller = { x: lane + paymentLength(gateway.y - bridge.y) - (gateway.y - bridge.y), y: gateway.y };
  const facilitator = { x: lane, y: 500 };
  const railY = 576;
  const rail = { from: 20, to: 340 };
  const blocks = blocksAround(gateway.x, rail.from, rail.to, 24, 4);
  const ringYs = [180, 216, 252, 288];
  return {
    orientation: "tall",
    width: 360,
    height: railY + 16,
    nodes: {
      agent: { at: agent, label: "right" },
      bridge: { at: bridge, label: "right" },
      gateway: { at: gateway, label: "above-end" },
      seller: { at: seller, label: "bottom" },
      facilitator: { at: facilitator, label: "right" },
    },
    rings: ringYs.map((y) => ({ x: lane, y })),
    ringRadii: { rx: 19, ry: 5 },
    laneAxis: "y",
    // Its top 14px above the bridge's glyph (20px half glyph); the label sits beside the glyph.
    bridgeBox: { x: 22, width: 324, bottom: 312, topPx: 34 },
    readout: { rows: ringYs.map((y) => ({ x: 84, y })), align: "start", width: 256 },
    priceChip: { node: "seller", side: "right" },
    rail: { y: railY, ...rail, blocks, settleAt: blocks.indexOf(gateway.x), label: { at: { x: rail.to, y: railY - 18 }, align: "end" } },
    tracks: [
      [agent, gateway, seller],
      [gateway, { x: gateway.x, y: railY }],
    ],
    paths: {
      request: [agent, gateway],
      price: [gateway, bridge],
      payment: [bridge, gateway, seller],
      settle: [gateway, { x: gateway.x, y: railY }],
      error: [bridge, agent],
    },
  };
}

export const FLOW_LAYOUTS: Readonly<Record<FlowOrientation, FlowLayout>> = { wide: wide(), tall: tall() };
