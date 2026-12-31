import { png } from '../../receipt-server/card.js';
import { readOnly, respond, scene } from '../../receipt-server/route.js';

/* 개인별 공유 그림. 주소가 같으면 그림도 늘 같다 */
export function onRequest(context) {
  const { request } = context, s = scene(context, '.png');
  return readOnly(request)
    || (s ? respond(request, 200, 'image/png', request.method === 'HEAD' ? null : png(s), { 'Cache-Control': 'public, max-age=31536000, immutable' })
      : respond(request, 404, 'text/plain; charset=utf-8', '없는 영수증이에요.', { 'Cache-Control': 'no-store' }));
}
