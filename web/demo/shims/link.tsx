import type { AnchorHTMLAttributes } from 'react';
import { go } from './navigation';
export default function Link({ href, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) { return <a href="#" {...p} onClick={(e) => { e.preventDefault(); go(href); }} />; }
