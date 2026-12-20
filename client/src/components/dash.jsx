import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../api';
import { Icon } from './Icon';
import { useToast } from './ui';

const prefersReducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---------- data: load once, then refresh quietly in the background ---------- */
export function useLive(url, intervalMs = 30000) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const failed = useRef(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get(url);
      setData(r.data);
      setUpdatedAt(new Date());
      failed.current = false;
    } catch (e) {
      if (!failed.current) toast(errMsg(e), 'error'); // tell the person once, not on every refresh
      failed.current = true;
    }
  }, [url, toast]);

  useEffect(() => {
    load();
    const t = setInterval(() => !document.hidden && load(), intervalMs);
    return () => clearInterval(t);
  }, [load, intervalMs]);

  return { data, updatedAt, reload: load };
}

// re-render every `ms` so "5 min ago" and the clock stay current
export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function ago(date, now = new Date()) {
  const s = Math.max(0, Math.round((now - new Date(date)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? 's' : ''} ago`;
}

export const greeting = (now = new Date()) => {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/* ---------- numbers that count up to their value ---------- */
export function CountUp({ value, format, duration = 900 }) {
  const fmt = format || ((n) => Math.round(n).toLocaleString('en-IN'));
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const to = Number(value) || 0;
    if (prefersReducedMotion()) {
      from.current = to;
      setShown(to);
      return undefined;
    }
    const start = performance.now();
    const f0 = from.current;
    let raf;
    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const v = f0 + (to - f0) * (1 - (1 - p) ** 3);
      from.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{fmt(shown)}</>;
}

/* ---------- tiny trend line ---------- */
export function Sparkline({ data = [], color = 'var(--accent)', width = 120, height = 44 }) {
  if (!data || data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const span = max - min || 1;
  const pad = 4;
  const pts = data.map((v, i) => [pad + (i / (data.length - 1)) * (width - pad * 2), pad + (1 - (v - min) / span) * (height - pad * 2)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${height} L${pts[0][0].toFixed(1)},${height} Z`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg className="spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={area} fill={color} opacity="0.1" />
      <path className="spark-line" d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
      <circle className="spark-dot" cx={lx} cy={ly} r="3" fill={color} />
    </svg>
  );
}

/* ---------- circular progress ---------- */
export function Ring({ value = 0, size = 150, stroke = 12, color = 'var(--accent)', track = 'rgba(255,255,255,.14)', children }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setShown(Math.max(0, Math.min(1, value))), 120);
    return () => clearTimeout(t);
  }, [value]);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          className="ring-arc"
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - shown)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

/* ---------- KPI card: label, change vs before, big number, trend ---------- */
export function Delta({ pct, label = 'vs last month' }) {
  if (pct == null || !Number.isFinite(pct)) return null;
  const up = pct >= 0;
  return (
    <span className={`delta ${up ? 'up' : 'down'}`} title={label}>
      <Icon name="arrow" size={13} stroke={2.4} />
      {Math.abs(Math.round(pct))}%
    </span>
  );
}

export function KpiCard({ label, value, format, delta, deltaLabel, spark, sparkLabel, color, hint }) {
  return (
    <div className="card kpi">
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        <Delta pct={delta} label={deltaLabel} />
      </div>
      <div className="kpi-body">
        <div>
          <div className="kpi-value"><CountUp value={value} format={format} /></div>
          {hint && <div className="kpi-hint">{hint}</div>}
        </div>
        {spark && (
          <div className="kpi-spark" title={sparkLabel}>
            <Sparkline data={spark} color={color} />
          </div>
        )}
      </div>
    </div>
  );
}

// grows from 0 to `pct` once it appears
export function GrowBar({ pct, tone }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setW(Math.max(0, Math.min(100, pct))), 150);
    return () => clearTimeout(t);
  }, [pct]);
  return (
    <div className="grow-bar"><div className={tone} style={{ width: `${w}%` }} /></div>
  );
}

/* ---------- chart tooltip in the app's style ---------- */
export function ChartTip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      {label != null && <div className="chart-tip-label">{label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey || p.name} className="chart-tip-row">
          <i style={{ background: p.color || p.fill }} />
          {p.name}: <b>{money ? money(p.value) : p.value}</b>
        </div>
      ))}
    </div>
  );
}

/* ---------- "live" indicator in the page header ---------- */
export function LiveStamp({ updatedAt, onRefresh }) {
  const now = useNow(15000);
  return (
    <button type="button" className="live-stamp" onClick={onRefresh} title="Refresh now">
      <span className="pulse" />
      {updatedAt ? `Updated ${ago(updatedAt, now)}` : 'Loading…'}
    </button>
  );
}
