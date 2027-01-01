import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/anek-devanagari/wght.css';
import '@fontsource/dm-serif-display/latin-400.css';
import '@fontsource/rozha-one/devanagari-400.css';
import './globals.css';
import './home.css';
import { Shell } from '@/ui/Shell';
export const metadata: Metadata = { title: 'Ekagrata Study Room', description: 'A quiet 150-desk study room at City Heights, Nirala Bazar, Chhatrapati Sambhajinagar.', manifest: '/manifest.webmanifest', icons: { icon: '/img/icon-192.png', apple: '/img/icon-192.png' }, robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#062a2e' };
/** Someone who was signed in last time sees the loading mark, not the home page, while their account opens. */
const KNOWN = "try{if(localStorage.getItem('known'))document.documentElement.classList.add('known')}catch{}";
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en-IN" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: KNOWN }} /></head><body><Shell>{children}</Shell></body></html>; }
