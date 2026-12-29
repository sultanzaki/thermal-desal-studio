import { BRAND } from '@/lib/brand.ts';

/** Placeholder mark until the product has a name and logo: three rising vapour lines over a flash chamber. */
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="#fff" fillOpacity=".14" stroke="#fff" strokeOpacity=".4" />
      <path d="M12 15c0-3 3-3 3-6M20 15c0-3 3-3 3-6M28 15c0-3 3-3 3-6" fill="none" stroke="#4cc5f4" strokeWidth="2.2" strokeLinecap="round" transform="translate(-4 0)" />
      <rect x="8" y="20" width="24" height="12" rx="3.5" fill="none" stroke="#fff" strokeWidth="2.2" />
      <path d="M12 27h16" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
export default function Wordmark() {
  return <span className="wordmark"><Mark /><b>{BRAND}</b></span>;
}
