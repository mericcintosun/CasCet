import { Beam, BeamTrack } from "@/components/motion/beam";
import { cn } from "@/lib/utils";

/**
 * The geometry of the CasCet mark (components/site/logo.tsx, viewBox 32): one node branching into three. Here the top
 * node is CasCet and the three branch nodes are the three open design-partner seats. Each branch runs from the
 * edge of the top node to the edge of its seat, so a pulse never crosses a node.
 */
const TOP = { cx: 16, cy: 8.25, r: 3.2 };
const SEATS = [6.92, 16, 25.08].map((cx) => ({ cx, cy: 23.75, r: 3 }));
const BRANCHES = [
  "M16 11.45V12.2C16 14.6 15.1 15.6 13.3 15.6C9.1 15.6 6.92 17.4 6.92 20.6V20.75",
  "M16 11.45V20.75",
  "M16 11.45V12.2C16 14.6 16.9 15.6 18.7 15.6C22.9 15.6 25.08 17.4 25.08 20.6V20.75",
];

/**
 * Three open seats: the mark of CasCet drawn as a map, pulses running from CasCet to each empty seat (only while
 * on screen), and the seats lighting up while the cell is hovered or focused. Decorative: the heading says "three".
 */
export function SeatMap({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="2 3 28 25" className={cn("overflow-visible", className)}>
      {BRANCHES.map((d) => (
        <BeamTrack key={d} d={d} />
      ))}
      {BRANCHES.map((d, i) => (
        <Beam key={d} d={d} duration={2.4} delay={i * 0.4} repeatDelay={1.6} segment={0.35} strokeWidth={0.5} />
      ))}
      <circle {...TOP} className="fill-primary [filter:drop-shadow(0_0_3px_hsl(var(--primary)/0.6))]" />
      {SEATS.map((seat) => (
        <circle
          key={seat.cx}
          {...seat}
          fill="none"
          stroke="currentColor"
          strokeWidth={0.4}
          strokeDasharray="1.1 0.95"
          className="text-muted-foreground transition-colors duration-base ease-out-expo group-focus-within/spot:text-primary group-hover/spot:text-primary"
        />
      ))}
    </svg>
  );
}
