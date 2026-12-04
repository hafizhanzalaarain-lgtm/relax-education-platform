// Shared dashboard building blocks for every panel home page: KPI cards, section cards,
// line, donut and bar charts. Charts are plain SVG, so they need no extra library.

export function KpiCard({ label, value, hint, tone = 'blue', icon }) {
  return (
    <div className={`kpi kpi-${tone}`}>
      <div className="kpi-icon" aria-hidden="true">{icon}</div>
      <div>
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">{value}</div>
        {hint && <div className="kpi-hint">{hint}</div>}
      </div>
    </div>
  );
}

export function DashCard({ title, action, children, className = '' }) {
  return (
    <section className={`dash-card ${className}`}>
      <div className="dash-card-head">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

// points: [{ label, value }]
export function LineChart({ points, height = 200 }) {
  const w = 600;
  const h = height;
  const pad = 28;
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;
  const xy = points.map((p, i) => [pad + i * step, h - pad - (p.value / max) * (h - pad * 2)]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');
  const area = `${line} L${pad + (points.length - 1) * step},${h - pad} L${pad},${h - pad} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="chart" role="img" aria-label="Line chart">
      <path d={area} fill="rgba(47,107,255,.12)" />
      <path d={line} fill="none" stroke="#2F6BFF" strokeWidth="3" strokeLinejoin="round" />
      {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill="#2F6BFF" />)}
      {points.map((p, i) => (
        <text key={p.label} x={pad + i * step} y={h - 6} textAnchor="middle" fontSize="12" fill="#6B7A90">{p.label}</text>
      ))}
    </svg>
  );
}

// segments: [{ label, value, color }]
export function Donut({ segments, centerLabel, centerValue }) {
  const total = Math.max(1, segments.reduce((s, x) => s + x.value, 0));
  const r = 56;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Donut chart">
        <circle cx="80" cy="80" r={r} fill="none" stroke="#EEF2F8" strokeWidth="22" />
        {segments.map((s) => {
          const len = (s.value / total) * c;
          const el = (
            <circle key={s.label} cx="80" cy="80" r={r} fill="none" stroke={s.color} strokeWidth="22"
              strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 80 80)" />
          );
          offset += len;
          return el;
        })}
        <text x="80" y="78" textAnchor="middle" fontSize="20" fontWeight="800" fill="#0E2A47">{centerValue}</text>
        <text x="80" y="96" textAnchor="middle" fontSize="11" fill="#6B7A90">{centerLabel}</text>
      </svg>
      <ul className="legend">
        {segments.map((s) => (
          <li key={s.label}><span className="dot" style={{ background: s.color }} />{s.label} <b>{s.value}</b></li>
        ))}
      </ul>
    </div>
  );
}

// bars: [{ label, value }]
export function BarChart({ bars, height = 200 }) {
  const w = 600;
  const h = height;
  const pad = 28;
  const max = Math.max(1, ...bars.map((b) => b.value));
  const slot = (w - pad * 2) / Math.max(1, bars.length);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="chart" role="img" aria-label="Bar chart">
      {bars.map((b, i) => {
        const bh = (b.value / max) * (h - pad * 2);
        const x = pad + i * slot + slot * 0.2;
        return (
          <g key={b.label}>
            <rect x={x} y={h - pad - bh} width={slot * 0.6} height={bh} rx="6" fill="#2F6BFF" />
            <text x={x + slot * 0.3} y={h - 8} textAnchor="middle" fontSize="12" fill="#6B7A90">{b.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
