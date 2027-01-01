import { tick as runTick } from '@ekagrata/core';
import { connect } from './firebase';
import { context, handle } from './handler';
export const api = (req: Request) => handle(req, connect());
export const tick = () => runTick(context(connect(), 'system', true));
