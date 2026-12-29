/** Small schematic of each process for the project list: drawn from the same shapes as the workspace diagrams. */
const C = { line: '#7f9db8', blue: '#087de0', cyan: '#4cc5f4', navy: '#0b2f55', red: '#d9534f', green: '#2e9e6b' };
export default function ProcessThumb({ process, label }: { process: string | null; label: string }) {
  const body = (() => {
    if (process === 'msf') return <><rect x="14" y="22" width="148" height="34" rx="6" fill="#fff" stroke={C.line} />{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <g key={i}><line x1={32 + i * 16} x2={32 + i * 16} y1="22" y2="56" stroke="#dbe6ef" /><rect x={18 + i * 16} y="48" width="12" height="3" fill={i < 6 ? C.blue : C.cyan} /></g>)}<path d="M4 39h10" stroke={C.red} strokeWidth="2" /><path d="M162 39h10" stroke={C.cyan} strokeWidth="2" /></>;
    if (process === 'mvc') return <><rect x="22" y="22" width="70" height="38" rx="7" fill="#fff" stroke={C.line} /><rect x="32" y="48" width="50" height="4" fill={C.blue} /><circle cx="130" cy="34" r="14" fill="#fff" stroke={C.line} /><path d="M92 28h24M92 40h24" stroke={C.green} strokeWidth="2" /><path d="M130 48v10H92" stroke={C.red} strokeWidth="2" fill="none" /></>;
    if (process === 'tvc') return <><path d="M12 28h30l12 10-12 10H12z" fill="#fff" stroke={C.line} /><path d="M54 38h12" stroke={C.red} strokeWidth="2" />{[0, 1, 2].map(i => <rect key={i} x={70 + i * 34} y="22" width="28" height="34" rx="5" fill="#fff" stroke={C.line} />)}<path d="M98 34h6M132 34h6" stroke={C.green} strokeWidth="2" /></>;
    return <>{[0, 1, 2, 3, 4].map(i => <g key={i}><rect x={12 + i * 32} y="20" width="26" height="38" rx="5" fill="#fff" stroke={C.line} /><rect x={17 + i * 32} y="48" width="16" height="3" fill={C.blue} />{i < 4 && <path d={`M${38 + i * 32} 28h6`} stroke={C.green} strokeWidth="2" />}</g>)}<path d="M2 28h10" stroke={C.red} strokeWidth="2" /></>;
  })();
  return (
    <div className="proj-badge" aria-hidden="true">
      <svg viewBox="0 0 176 76" preserveAspectRatio="xMidYMid meet">{body}</svg>
      <b>{label}</b>
    </div>
  );
}
