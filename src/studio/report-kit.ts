import { LOGO_WHITE } from './logo-data.ts';
/** Shared pieces of the PDF reports (pdfmake document definitions). */
export const NAVY = '#0b2f55', BLUE = '#197fae', GRID = '#d3e0ec', MUTED = '#60717e', WARN = '#6b4a00';
export const f = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '-');
export const LAYOUT = {
  hLineWidth: (i: number, n: { table: { body: unknown[] } }) => (i === 1 ? 1 : i === 0 || i === n.table.body.length ? 0.5 : 0.2),
  vLineWidth: () => 0, hLineColor: (i: number) => (i === 1 ? BLUE : GRID),
  paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3,
  fillColor: (row: number) => (row === 0 ? '#e9f3fd' : row % 2 === 0 ? '#f8fbfe' : null),
};
export const th = (t: string, align = 'right') => ({ text: t, bold: true, fontSize: 8, color: NAVY, alignment: align });
export const td = (t: string | number, align = 'right') => ({ text: String(t), alignment: align });
export const h = (t: string) => ({ text: t, style: 'h', margin: [0, 14, 0, 6] });
export const kv = (rows: [string, string][]) => ({
  table: { widths: ['*', 'auto'], body: rows.map(([k, v]) => [{ text: k, color: MUTED }, { text: v, alignment: 'right', bold: true }]) },
  layout: { ...LAYOUT, fillColor: (row: number) => (row % 2 === 1 ? '#f8fbfe' : null), hLineWidth: () => 0.2 },
});

/** Page frame shared by all reports. */
export function frame(brand: string, kind: string, title: string, content: unknown[]): Record<string, unknown> {
  return {
    pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [36, 54, 36, 40],
    info: { title: `${brand}: ${kind}, ${title}`, author: brand },
    defaultStyle: { fontSize: 9, color: '#243442' },
    styles: { h: { fontSize: 12, bold: true, color: NAVY }, title: { fontSize: 20, bold: true, color: NAVY } },
    // The logo keeps its own colours, so it sits on a navy band drawn behind the page.
    background: () => ({ canvas: [{ type: 'rect', x: 0, y: 0, w: 842, h: 40, color: NAVY }] }),
    header: { margin: [36, 6, 36, 0], columns: [{ image: LOGO_WHITE, width: 84 }, { text: kind, alignment: 'right', color: '#cfe0f3', fontSize: 9, margin: [0, 10, 0, 0] }] },
    footer: (page: number, pages: number) => ({ margin: [36, 0, 36, 0], columns: [{ text: 'Screening calculation, not a performance guarantee.', color: MUTED, fontSize: 8 }, { text: `${page} / ${pages}`, alignment: 'right', color: MUTED, fontSize: 8 }] }),
    content,
  };
}

async function loadScript(src: string) {
  await new Promise<void>((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => bad(new Error(`Could not load ${src}`)); document.head.appendChild(s); });
}

/** Loads pdfmake on demand and downloads the document as `${prefix}_${name}_${yyyymmdd}.pdf`. */
export async function downloadPdf(doc: Record<string, unknown>, prefix: string, name: string) {
  const w = window as unknown as { pdfMake?: { createPdf: (d: unknown) => { download: (n: string) => void } } };
  if (!w.pdfMake?.createPdf) { await loadScript('/vendor/pdfmake/pdfmake.min.js'); await loadScript('/vendor/pdfmake/vfs_fonts.js'); }
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const slug = (name || 'project').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'project';
  w.pdfMake!.createPdf(doc).download(`${prefix}_${slug}_${day}.pdf`);
}
