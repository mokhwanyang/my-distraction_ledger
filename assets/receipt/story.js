/* 영수증 문구: 화면의 애니메이션과 서버의 공유 카드가 함께 쓴다. a·b는 어제·오늘의 분 합계 */
export const EDITION = 'v1'; /* 카드 그림이나 문구를 바꾸면 올린다. 주소가 달라져야 SNS가 옛 그림을 다시 쓰지 않는다 */
export const LIMIT = 1440;
const two = v => String(v).padStart(2, '0');
export const clock = n => `${Math.floor(n / 60)}시간 ${two(n % 60)}분`;
const amount = n => n >= 60 ? clock(n) : `${n}분`;

/* 차액은 오늘 − 어제. 기입장의 '아낀 시간'과 부호가 반대다 */
export function story(a, b) {
  const diff = b - a, d = Math.abs(diff);
  const delta = (diff < 0 ? '−' : diff > 0 ? '+' : '') + amount(d);
  let lines;
  if (diff === -1) lines = ['1분 차이로 영수증까지', '뽑아 드렸습니다.'];
  else if (diff === 0) lines = ['복사한 거 아닙니다.', '진짜 똑같아요.'];
  else if (diff < 0) lines = [d < 60 ? `남은 ${d}분은` : '남은 시간은', '어디에 쓰셨죠?'];
  else if (diff < 60) lines = [`${d}분 추가요.`, '봉투는 드릴까요?'];
  else lines = ['고객님, 한도는', '확인하셨죠?'];
  return { a, b, diff, delta, lines };
}
export const describe = s => `어제 ${clock(s.a)} · 오늘 ${clock(s.b)} · 차액 ${s.delta} · ${s.lines.join(' ')}`;

/* 주소의 '120-119'를 읽는다. 0~1440 정수 둘이 아니면 null */
export function readPair(s) {
  const m = /^(0|[1-9]\d{0,3})-(0|[1-9]\d{0,3})$/.exec(s);
  return m && +m[1] <= LIMIT && +m[2] <= LIMIT ? story(+m[1], +m[2]) : null;
}
