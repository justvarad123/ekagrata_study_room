import { api } from '../dist/main.mjs';
export default (req) => api(req);
export const config = { path: '/api' };
