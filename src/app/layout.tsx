import type { Metadata, Viewport } from 'next';
import './globals.css';
import { BRAND, BRAND_TAGLINE } from '@/lib/brand.ts';

export const metadata: Metadata = {
  title: { default: BRAND, template: `%s | ${BRAND}` },
  description: BRAND_TAGLINE,
  icons: { icon: '/assets/favicon.png' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#06284d' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
