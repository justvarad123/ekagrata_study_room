import type { Config } from '@netlify/functions';
import { tick } from '@ekagrata/core';
import { connect } from '../src/firebase';
import { context } from '../src/handler';
export default async () => { await tick(context(connect(), 'system', true)); };
export const config: Config = { schedule: '*/5 * * * *' };
