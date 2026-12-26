import type { Totals } from "../lib/chain";
import { CAPS } from "../config";
import { count } from "../lib/format";

const ROWS = 30;
const CELL = 10;

/** `issued` seats as whole columns plus one part column, growing away from the Zeroth aisle. */
function filled(issued: number, startColumn: number, direction: 1 | -1) {
  const full = Math.floor(issued / ROWS);
  const rest = issued % ROWS;
  const shapes = [];
  if (full) shapes.push({ x: (direction === 1 ? startColumn : startColumn - full) * CELL, width: full * CELL, height: ROWS * CELL });
  if (rest) shapes.push({ x: (direction === 1 ? startColumn + full : startColumn - full - 1) * CELL, width: CELL, height: rest * CELL });
  return shapes;
}

/** 3,000 seats drawn as 100 columns of 30, so the 49 / 2 / 49 split is literal. */
export function SeatPlan({ totals }: { totals?: Totals }) {
  const a = totals?.individuals ?? 0;
  const z = totals?.zeroth ?? 0;
  const b = totals?.organisations ?? 0;
  const label = totals
    ? `Seat plan of ${count(CAPS.total)} seats. Individuals ${count(a)} of ${count(CAPS.individual)} issued, Zeroth ${z} of ${CAPS.zeroth}, organisations ${count(b)} of ${count(CAPS.organisation)}.`
    : `Seat plan of ${count(CAPS.total)} seats. Live counts have not loaded yet.`;
  return (
    <svg className="plan" viewBox="0 0 1000 300" role="img" aria-label={label}>
      <defs>
        {(["a", "z", "b"] as const).map((pool) => (
          <g key={pool}>
            <pattern id={`open-${pool}`} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
              <rect x="1.5" y="1.5" width="7" height="7" className={`seat-open-${pool}`} />
            </pattern>
            <pattern id={`taken-${pool}`} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
              <rect x="1" y="1" width="8" height="8" className={`seat-taken-${pool}`} />
            </pattern>
          </g>
        ))}
      </defs>
      <rect x="0" width="490" height="300" fill="url(#open-a)" />
      <rect x="490" width="20" height="300" fill="url(#open-z)" />
      <rect x="510" width="490" height="300" fill="url(#open-b)" />
      {filled(a, 49, -1).map((shape) => <rect key={`a${shape.x}`} {...shape} fill="url(#taken-a)" />)}
      {filled(z, 49, 1).map((shape) => <rect key={`z${shape.x}`} {...shape} fill="url(#taken-z)" />)}
      {filled(b, 51, 1).map((shape) => <rect key={`b${shape.x}`} {...shape} fill="url(#taken-b)" />)}
    </svg>
  );
}
