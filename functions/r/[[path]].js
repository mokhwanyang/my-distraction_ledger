import { EDITION, clock } from '../../assets/receipt/story.js';
import { readOnly, respond, scene } from '../../receipt-server/route.js';

/* 공유 주소. SNS는 여기서 카드 정보를 읽고, 사람은 곧바로 기입장으로 넘어간다 */
const CSP = "default-src 'none'; img-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'";
const page = (head, body) => `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
${head}
<style>body{display:grid;place-items:center;min-height:100vh;margin:0;background:#faf6ed;font:700 17px/1.65 sans-serif}a{width:min(94vw,680px);text-align:center;color:#00473d}img{display:block;width:100%;height:auto;margin:0 0 20px;border-radius:10px}</style>
</head><body>
${body}
</body></html>`;

/* 값은 모두 검사한 숫자와 정해진 문구라 따로 이스케이프할 것이 없다 */
function sharePage(s, origin) {
  const key = `${EDITION}/${s.a}-${s.b}`, url = `${origin}/r/${key}`, img = `${origin}/card/${key}.png`;
  const title = `딴짓 영수증 · ${s.delta}`;
  const desc = `어제 ${clock(s.a)} · 오늘 ${clock(s.b)} · ${s.lines.join(' ')}`;
  const alt = `${desc} 차액 ${s.delta}. 나도 영수증 발급받기`;
  /* X는 twitter:title을 그림 왼쪽 아래에 덧씌운다. 영수증 내용을 되풀이하지 않게 짧은 이름만 쓴다. 비우면 카드가 안 뜰 수 있다 */
  return page(`<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="한꼬집 스튜디오">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${img}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="600">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="딴짓 기입장">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${img}">
<meta name="twitter:image:alt" content="${alt}">`,
  /* 미리보기를 만드는 숨은 화면은 넘기지 않는다. 넘기면 카드 대신 첫 화면을 읽을 수 있다 */
  `<script>(function go(){document.visibilityState==='visible'?location.replace('/'):document.addEventListener('visibilitychange',go,{once:true})})()</script>
<a href="/"><img src="${img}" width="1200" height="600" alt="${alt}">딴짓 기입장 열기 →</a>`);
}

export function onRequest(context) {
  const { request } = context, s = scene(context), html = 'text/html; charset=utf-8';
  return readOnly(request)
    || (s ? respond(request, 200, html, sharePage(s, new URL(request.url).origin), { 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': CSP })
      : respond(request, 404, html, page('<title>없는 영수증 · 딴짓 기입장</title>', '<a href="/">없는 영수증이에요.<br>딴짓 기입장 열기 →</a>'), { 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP }));
}
