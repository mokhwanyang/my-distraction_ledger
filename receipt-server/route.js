import { EDITION, readPair } from '../assets/receipt/story.js';

/* /r/v1/120-119, /card/v1/120-119.png 처럼 생긴 주소만 받는다. 뒤에 붙는 ?fbclid= 등은 무시한다 */
export function scene(context, ending = '') {
  const path = [context.params.path].flat().filter(Boolean);
  if (path.length !== 2 || path[0] !== EDITION || !path[1].endsWith(ending)) return null;
  return readPair(ending ? path[1].slice(0, -ending.length) : path[1]);
}
export function respond(request, status, type, body, headers = {}) {
  return new Response(request.method === 'HEAD' ? null : body, {
    status, headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...headers },
  });
}
export const readOnly = request => request.method === 'GET' || request.method === 'HEAD' ? null
  : new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
