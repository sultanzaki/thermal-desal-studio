import { useId, type ReactNode } from 'react';

/* Drawing kit for the process flow diagrams (PFD). Monochrome engineering style: equipment symbols, numbered streams in
   diamonds, line types for liquid / vapor / utility, a stream table, an equipment list, notes and a title block.
   Everything is plain SVG so "Save as PNG" captures the whole sheet. */

export const INK = '#13293d';
const GREY = '#5d7184';
export const n = (v: number | undefined, d = 1) => (v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));

export type LineKind = 'proc' | 'vapor' | 'util';
const LINE: Record<LineKind, { w: number; dash?: string }> = { proc: { w: 1.9 }, vapor: { w: 1.7, dash: '9 4' }, util: { w: 1.5, dash: '12 3 2 3' } };

export function useUid() { return 'pf' + useId().replace(/[^a-zA-Z0-9]/g, ''); }

export function Defs({ uid }: { uid: string }) {
  return <defs><marker id={`${uid}-ar`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 1 10 5 0 9z" fill={INK} /></marker></defs>;
}

/** A process line, orthogonal, with an arrowhead on the last segment. */
export function Ln({ d, kind = 'proc', uid, arrow = true, title }: { d: string; kind?: LineKind; uid: string; arrow?: boolean; title?: string }) {
  const s = LINE[kind];
  return <path d={d} fill="none" stroke={INK} strokeWidth={s.w} strokeDasharray={s.dash} strokeLinejoin="round" markerEnd={arrow ? `url(#${uid}-ar)` : undefined}>{title && <title>{title}</title>}</path>;
}

/** Stream number in a diamond, sitting on a line. */
export function SNo({ x, y, no }: { x: number; y: number; no: string | number }) {
  return (
    <g>
      <path d={`M${x} ${y - 12}L${x + 13} ${y}L${x} ${y + 12}L${x - 13} ${y}Z`} fill="#fff" stroke={INK} strokeWidth="1.3" />
      <text x={x} y={y + 3.6} textAnchor="middle" className="pf-t b">{no}</text>
    </g>
  );
}

/** Equipment tag and name. `x`,`y` is the baseline of the tag. */
export function ETag({ x, y, id, name, anchor = 'middle' }: { x: number; y: number; id: string; name?: string; anchor?: 'start' | 'middle' | 'end' }) {
  return <g><text x={x} y={y} textAnchor={anchor} className="pf-t b">{id}</text>{name && <text x={x} y={y + 13} textAnchor={anchor} className="pf-t m">{name}</text>}</g>;
}

/** Label placed next to a line (stream name, utility). */
export function LText({ x, y, children, anchor = 'start', mute = false }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; mute?: boolean }) {
  return <text x={x} y={y} textAnchor={anchor} className={`pf-t${mute ? ' m' : ''}`}>{children}</text>;
}

const SHELL = { fill: '#fff', stroke: INK, strokeWidth: 1.7 } as const;

/** Tube bundle: tube sheets at both ends and parallel tubes. */
export function Bundle({ x, y, w, rows = 5, gap = 7 }: { x: number; y: number; w: number; rows?: number; gap?: number }) {
  const h = (rows - 1) * gap;
  return (
    <g stroke={INK} strokeWidth="1.1" fill="none" aria-hidden="true">
      <path d={`M${x} ${y - 5}V${y + h + 5}M${x + w} ${y - 5}V${y + h + 5}`} strokeWidth="1.6" />
      {Array.from({ length: rows }, (_, i) => <path key={i} d={`M${x} ${y + i * gap}H${x + w}`} />)}
    </g>
  );
}

/** Vertical evaporator effect: shell, spray header, tube bundle, demister and the brine level. */
export function Evaporator({ x, y, w, h, spray = true }: { x: number; y: number; w: number; h: number; spray?: boolean }) {
  const by = y + 44, lvl = y + h * 0.76;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="10" {...SHELL} />
      {spray && <g stroke={INK} strokeWidth="1.2" fill="none" aria-hidden="true"><path d={`M${x + 10} ${y + 22}H${x + w - 10}`} />{[0.2, 0.4, 0.6, 0.8].map(k => <path key={k} d={`M${x + w * k} ${y + 22}v7m-2.5 -2.5 2.5 2.5 2.5 -2.5`} />)}</g>}
      <Bundle x={x + 12} y={by} w={w - 24} rows={5} gap={7.5} />
      <path d={`M${x + 4} ${y + 14}H${x + w - 4}`} stroke={GREY} strokeWidth="1" strokeDasharray="2 3" aria-hidden="true" />
      <path d={`M${x + 4} ${lvl}h${(w - 8) / 6}q${(w - 8) / 24} -4 ${(w - 8) / 12} 0t${(w - 8) / 12} 0 ${(w - 8) / 12} 0 ${(w - 8) / 12} 0 ${(w - 8) / 12} 0`} fill="none" stroke={INK} strokeWidth="1.2" aria-hidden="true" />
    </g>
  );
}

/** Horizontal shell and tube heat exchanger. */
export function ShellTube({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const rows = Math.max(2, Math.floor((h - 16) / 8));
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={Math.min(14, h / 3)} {...SHELL} />
      <Bundle x={x + 14} y={y + (h - (rows - 1) * 8) / 2} w={w - 28} rows={rows} gap={8} />
    </g>
  );
}

/** Centrifugal pump: circle with the discharge nozzle on top. */
export function Pump({ x, y, r = 12 }: { x: number; y: number; r?: number }) {
  return (
    <g stroke={INK} strokeWidth="1.5" fill="#fff" aria-hidden="true">
      <circle cx={x} cy={y} r={r} /><path d={`M${x - r * 0.62} ${y + r * 0.78}L${x + r * 0.95} ${y}L${x - r * 0.62} ${y - r * 0.78}`} fill="none" />
    </g>
  );
}

/** Compressor / blower: the funnel narrows toward the discharge. `dir` 1 flows left to right. */
export function Compressor({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g stroke={INK} strokeWidth="1.7" fill="#fff" aria-hidden="true">
      <path d={`M${x} ${y}L${x + w} ${y + h * 0.22}V${y + h * 0.78}L${x} ${y + h}Z`} />
      <path d={`M${x + w * 0.2} ${y + h * 0.26}L${x + w * 0.8} ${y + h * 0.4}M${x + w * 0.2} ${y + h * 0.74}L${x + w * 0.8} ${y + h * 0.6}`} fill="none" strokeWidth="1.2" />
    </g>
  );
}

/** Steam jet thermocompressor: motive nozzle, suction chamber, mixing throat and diffuser. */
export function EjectorSym({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const c = y + h / 2;
  return (
    <g stroke={INK} strokeWidth="1.7" fill="#fff" aria-hidden="true">
      <path d={`M${x} ${c - h * 0.5}H${x + w * 0.38}L${x + w * 0.52} ${c - h * 0.14}H${x + w * 0.62}L${x + w} ${c - h * 0.5}V${c + h * 0.5}L${x + w * 0.62} ${c + h * 0.14}H${x + w * 0.52}L${x + w * 0.38} ${c + h * 0.5}H${x}Z`} />
      <path d={`M${x + w * 0.1} ${c - h * 0.2}L${x + w * 0.42} ${c - h * 0.06}V${c + h * 0.06}L${x + w * 0.1} ${c + h * 0.2}`} fill="none" strokeWidth="1.2" />
    </g>
  );
}

export interface SRow { no: string | number; name: string; ph: string; t?: number; p?: number; m: number; s?: number }
export interface ERow { tag: string; name: string; duty?: string; area?: string; temp?: string; note?: string }
interface Col { h: string; u?: string; w: number; al?: 'start' | 'end' | 'middle' }

const RH = 15.5;
function Tbl({ x, y, cols, rows, title }: { x: number; y: number; cols: Col[]; rows: string[][]; title: string }) {
  const W = cols.reduce((a, c) => a + c.w, 0), hh = 30;
  let cx = x; const xs = cols.map(c => { const v = cx; cx += c.w; return v; });
  return (
    <g>
      <text x={x} y={y - 7} className="pf-t b" style={{ letterSpacing: '.06em' }}>{title}</text>
      <rect x={x} y={y} width={W} height={hh + rows.length * RH} fill="none" stroke={INK} strokeWidth="1.2" />
      <rect x={x} y={y} width={W} height={hh} fill="#e9eff5" stroke={INK} strokeWidth="1.2" />
      {cols.map((c, i) => <g key={i}>
        {i > 0 && <path d={`M${xs[i]} ${y}V${y + hh + rows.length * RH}`} stroke="#9fb1c1" strokeWidth=".8" />}
        <text x={c.al === 'end' ? xs[i] + c.w - 6 : c.al === 'middle' ? xs[i] + c.w / 2 : xs[i] + 6} y={y + (c.u ? 13 : 19)} textAnchor={c.al ?? 'start'} className="pf-t b" style={{ fontSize: 9.5 }}>{c.h}</text>
        {c.u && <text x={c.al === 'end' ? xs[i] + c.w - 6 : c.al === 'middle' ? xs[i] + c.w / 2 : xs[i] + 6} y={y + 25} textAnchor={c.al ?? 'start'} className="pf-t m" style={{ fontSize: 9 }}>{c.u}</text>}
      </g>)}
      {rows.map((r, j) => <g key={j}>
        <path d={`M${x} ${y + hh + j * RH}H${x + W}`} stroke={j === 0 ? INK : '#d6e0ea'} strokeWidth={j === 0 ? 1.2 : .7} />
        {r.map((v, i) => <text key={i} x={cols[i].al === 'end' ? xs[i] + cols[i].w - 6 : cols[i].al === 'middle' ? xs[i] + cols[i].w / 2 : xs[i] + 6} y={y + hh + j * RH + 11} textAnchor={cols[i].al ?? 'start'} className={`pf-t${i === 0 ? ' b' : ''}`} style={{ fontSize: 10 }}>{v}</text>)}
      </g>)}
    </g>
  );
}

const S_COLS: Col[] = [{ h: 'No.', w: 34, al: 'middle' }, { h: 'Stream', w: 200 }, { h: 'Phase', w: 40, al: 'middle' }, { h: 'T', u: '°C', w: 50, al: 'end' }, { h: 'P', u: 'kPa abs', w: 62, al: 'end' }, { h: 'Flow', u: 'kg/s', w: 62, al: 'end' }, { h: 'Flow', u: 't/h', w: 58, al: 'end' }, { h: 'Salinity', u: 'g/kg', w: 56, al: 'end' }];
const E_COLS: Col[] = [{ h: 'Tag', w: 50 }, { h: 'Service', w: 200 }, { h: 'Duty', u: 'MW', w: 54, al: 'end' }, { h: 'Area', u: 'm²', w: 64, al: 'end' }, { h: 'Temp.', u: '°C', w: 56, al: 'end' }, { h: 'Remark', w: 140 }];

export interface SheetProps {
  uid: string; W: number; drawH: number; children: ReactNode;
  streams: SRow[]; equips: ERow[];
  project: string; title: string; basis: string; drawingNo: string; notes?: string[];
}

/** The drawing sheet: frame, the drawing itself, stream table, equipment list, legend, notes and title block. */
export function Sheet({ uid, W, drawH, children, streams, equips, project, title, basis, drawingNo, notes = [] }: SheetProps) {
  const M = 22, sw = S_COLS.reduce((a, c) => a + c.w, 0), ew = E_COLS.reduce((a, c) => a + c.w, 0);
  const blocks = Math.max(1, Math.min(3, Math.floor((W - 2 * M + 24) / (sw + 24))));
  const split = <T,>(a: T[], k: number) => { const per = Math.ceil(a.length / k); return Array.from({ length: k }, (_, i) => a.slice(i * per, (i + 1) * per)).filter(b => b.length); };
  const sRows = streams.map(r => [String(r.no), r.name, r.ph, n(r.t, 1), n(r.p, r.p !== undefined && r.p < 10 ? 2 : 1), n(r.m, r.m < 10 ? 3 : 2), n(r.m * 3.6, 1), r.s === undefined ? '—' : n(r.s, 1)]);
  const eRows = equips.map(r => [r.tag, r.name, r.duty ?? '—', r.area ?? '—', r.temp ?? '—', r.note ?? '']);
  const sB = split(sRows, blocks), eB = split(eRows, Math.max(1, Math.min(blocks, Math.floor((W - 2 * M + 24) / (ew + 24)))));
  const gapX = blocks > 1 ? (W - 2 * M - blocks * sw) / (blocks - 1) : 0;
  const sH = Math.max(...sB.map(b => 30 + b.length * RH)), eH = Math.max(...eB.map(b => 30 + b.length * RH));
  const y1 = drawH + 34, y2 = y1 + sH + 40, y3 = y2 + eH + 26;
  const botH = 112, H = y3 + botH + M;
  const tbW = 392, tbX = W - M - tbW, tbY = y3;
  const eGap = eB.length > 1 ? (W - 2 * M - eB.length * ew) / (eB.length - 1) : 0;
  const lg = M + 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: Math.min(W, 1180) }} role="img" aria-label={`${title}. Process flow diagram with stream table and equipment list.`}>
      <Defs uid={uid} />
      <rect x="0" y="0" width={W} height={H} fill="#fff" />
      <rect x="6" y="6" width={W - 12} height={H - 12} fill="none" stroke={INK} strokeWidth="1.6" />
      <rect x="11" y="11" width={W - 22} height={H - 22} fill="none" stroke={INK} strokeWidth=".7" />
      {children}
      <path d={`M${M} ${drawH + 6}H${W - M}`} stroke={INK} strokeWidth=".8" />
      {sB.map((b, i) => <Tbl key={i} x={M + i * (sw + gapX)} y={y1} cols={S_COLS} rows={b} title={i === 0 ? 'STREAM TABLE' : 'STREAM TABLE (CONTINUED)'} />)}
      {eB.map((b, i) => <Tbl key={i} x={M + i * (ew + eGap)} y={y2} cols={E_COLS} rows={b} title={i === 0 ? 'MAJOR EQUIPMENT' : 'MAJOR EQUIPMENT (CONTINUED)'} />)}
      {/* legend */}
      <g>
        <text x={lg} y={y3 + 10} className="pf-t b" style={{ letterSpacing: '.06em' }}>LEGEND</text>
        <rect x={lg - 4} y={y3 + 18} width="330" height="86" fill="none" stroke={INK} strokeWidth="1" />
        {([['Process liquid', 'proc'], ['Vapor', 'vapor'], ['Utility: steam, seawater', 'util']] as [string, LineKind][]).map(([l, k], i) => <g key={l}>
          <Ln d={`M${lg + 6} ${y3 + 38 + i * 21}H${lg + 50}`} kind={k} uid={uid} arrow={false} /><text x={lg + 58} y={y3 + 42 + i * 21} className="pf-t">{l}</text></g>)}
        <SNo x={lg + 222} y={y3 + 38} no="1" /><text x={lg + 242} y={y3 + 42} className="pf-t">Stream no.</text>
        <text x={lg + 196} y={y3 + 63} className="pf-t b">E-101</text><text x={lg + 242} y={y3 + 63} className="pf-t">Equipment tag</text>
        <text x={lg + 207} y={y3 + 84} className="pf-t">—</text><text x={lg + 242} y={y3 + 84} className="pf-t">Not calculated</text>
      </g>
      {/* notes */}
      <g>
        <text x={lg + 350} y={y3 + 10} className="pf-t b" style={{ letterSpacing: '.06em' }}>NOTES</text>
        {notes.map((t, i) => <text key={i} x={lg + 350} y={y3 + 30 + i * 15} className="pf-t m" style={{ fontSize: 10 }}>{i + 1}. {t}</text>)}
      </g>
      {/* title block */}
      <g>
        <rect x={tbX} y={tbY} width={tbW} height={botH - 8} fill="none" stroke={INK} strokeWidth="1.5" />
        <path d={`M${tbX} ${tbY + 30}H${tbX + tbW}M${tbX} ${tbY + 66}H${tbX + tbW}M${tbX + 150} ${tbY + 66}V${tbY + botH - 8}M${tbX + 270} ${tbY + 66}V${tbY + botH - 8}`} stroke={INK} strokeWidth="1" />
        <text x={tbX + 7} y={tbY + 11} className="pf-t m" style={{ fontSize: 8 }}>PROJECT</text><text x={tbX + 7} y={tbY + 24} className="pf-t b" style={{ fontSize: 12 }}>{project}</text>
        <text x={tbX + 7} y={tbY + 42} className="pf-t m" style={{ fontSize: 8 }}>TITLE</text><text x={tbX + 7} y={tbY + 58} className="pf-t b" style={{ fontSize: 11.5 }}>{title}</text>
        <text x={tbX + 7} y={tbY + 77} className="pf-t m" style={{ fontSize: 8 }}>DRAWING NO.</text><text x={tbX + 7} y={tbY + 94} className="pf-t b">{drawingNo}</text>
        <text x={tbX + 157} y={tbY + 77} className="pf-t m" style={{ fontSize: 8 }}>SHEET</text><text x={tbX + 157} y={tbY + 94} className="pf-t b">1 of 1</text>
        <text x={tbX + 277} y={tbY + 77} className="pf-t m" style={{ fontSize: 8 }}>SCALE</text><text x={tbX + 277} y={tbY + 94} className="pf-t b">Not to scale</text>
        <text x={tbX - 8} y={tbY + botH - 16} textAnchor="end" className="pf-t m" style={{ fontSize: 9.5 }}>{basis}</text>
      </g>
    </svg>
  );
}
