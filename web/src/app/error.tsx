'use client';
import { useEffect } from 'react';
import { Button } from '@/ui/kit';
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <div className="stack"><h1>This page stopped working</h1><p className="lead">Your seat, points and payments are safe. Try the page again. If it keeps happening, tell the study room what you were doing.</p><Button onClick={reset}>Try again</Button></div>;
}
