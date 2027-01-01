import { tick } from '../dist/main.mjs';
export default async () => { await tick(); };
export const config = { schedule: '*/5 * * * *' };
