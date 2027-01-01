import { Suspense } from 'react';
import { SEAT_COUNT } from '@ekagrata/core';
import { Claim } from '@/screens/Claim';
export const dynamicParams = false;
export const generateStaticParams = () => Array.from({ length: SEAT_COUNT }, (_, i) => ({ seatId: String(i + 1).padStart(3, '0') }));
export default function Page() { return <Suspense><Claim /></Suspense>; }
