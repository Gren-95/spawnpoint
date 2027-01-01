import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { findNearest, getScaleTop, placePoints, splitAtGaps, type ChartPoint } from '../../../utils/drawChart';

interface StatChartProps {
  title: string;
  hint?: string;
  points: ChartPoint[]; // At least two.
  lowestTop: number;
  format: (value: number) => string;
}

const formatTime = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function StatChart({ title, hint, points, lowestTop, format }: StatChartProps) {
  const [pickedAt, setPickedAt] = useState<number>(); // A time, as new samples shift the positions.
  const top = getScaleTop(Math.max(...points.map(({ value }) => value)), lowestTop);
  const positions = placePoints(points, top);
  const lastIndex = points.length - 1;
  const pickedIndex = points.findIndex(({ at }) => at === pickedAt);
  const index = pickedIndex === -1 ? lastIndex : pickedIndex;
  const isPicked = pickedIndex !== -1;
  const { x, y } = positions[index];

  function pickFromPointer(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setPickedAt(points[findNearest(positions, ((event.clientX - left) / width) * 100)].at);
  }

  function pickFromKey(event: KeyboardEvent) {
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: lastIndex }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setPickedAt(points[Math.min(lastIndex, Math.max(0, target))].at);
  }

  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm text-mc-muted">{title}</h2>
        {isPicked && <span className="text-xs text-mc-muted">{formatTime(points[index].at)}</span>}
      </div>
      <p className="text-xl font-semibold text-gray-100">{format(points[index].value)}</p>

      <div className="mt-3 text-xs text-mc-muted">{format(top)}</div>
      <div
        role="slider" tabIndex={0} aria-label={`${title}, last hour`} aria-orientation="horizontal"
        aria-valuemin={0} aria-valuemax={lastIndex} aria-valuenow={index}
        aria-valuetext={`${format(points[index].value)} at ${formatTime(points[index].at)}`}
        onPointerMove={pickFromPointer} onPointerDown={pickFromPointer} onPointerLeave={() => setPickedAt(undefined)}
        onKeyDown={pickFromKey} onBlur={() => setPickedAt(undefined)}
        className="relative h-24 touch-pan-y border-y border-mc-border"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible text-mc-green">
          {splitAtGaps(points, positions).map((stretch) => {
            const line = stretch.map((position) => `${position.x},${position.y}`).join(' ');
            return (
              <g key={stretch[0].x}>
                <polygon points={`${stretch[0].x},100 ${line} ${stretch[stretch.length - 1].x},100`} fill="currentColor" opacity={0.12} />
                <polyline points={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {isPicked && <div className="absolute inset-y-0 w-px bg-mc-field" style={{ left: `${x}%` }} />}
        <div className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mc-green ring-2 ring-mc-panel" style={{ left: `${x}%`, top: `${y}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-mc-muted">
        <span>{formatTime(points[0].at)}</span>
        {hint && <span>{hint}</span>}
        <span>{formatTime(points[lastIndex].at)}</span>
      </div>
    </section>
  );
}
