import type { Config } from '@netlify/functions';
import { connect } from '../src/firebase';
import { handle } from '../src/handler';
export default (req: Request) => handle(req, connect());
export const config: Config = { path: '/api' };
