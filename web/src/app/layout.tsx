import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/anek-latin/wdth.css';
import './globals.css';
import { Shell } from '@/ui/Shell';
export const metadata: Metadata = { title: 'Ekagrata Study Room', description: 'See free seats, take one, or lend yours.', manifest: '/manifest.webmanifest', icons: '/icon.svg', robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#fbfcff' };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en-IN"><body><Shell>{children}</Shell></body></html>; }
