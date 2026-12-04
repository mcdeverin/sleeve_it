/**
 * A real sparkline of cumulative estimated value added by month.
 * It plots the current estimate of what was added, not reconstructed prices.
 */
export default function ValueSparkline({ points }) {
  const values = points.map((point) => point.value);
  const max = Math.max(...values, 1);
  const W = 600;
  const H = 120;
  const P = 8;

  const x = (index) => P + (index * (W - P * 2)) / Math.max(points.length - 1, 1);
  const y = (value) => H - P - (value / max) * (H - P * 2);

  const line = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`)
    .join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-4 h-[104px] w-full text-ink"
      role="img"
      aria-label="Estimated value added over the last six months"
      preserveAspectRatio="none"
    >
      {[0.25, 0.5, 0.75, 1].map((fraction) => (
        <line
          key={fraction}
          x1={P}
          x2={W - P}
          y1={y(max * fraction)}
          y2={y(max * fraction)}
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeDasharray="4 7"
          strokeWidth="1"
        />
      ))}
      <path d={area} fill="currentColor" fillOpacity="0.05" />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {points.map((point, index) => (
        <circle key={point.label + index} cx={x(index)} cy={y(point.value)} r="2.6" fill="currentColor" />
      ))}
    </svg>
  );
}