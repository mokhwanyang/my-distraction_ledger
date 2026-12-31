/**
 * 공유 카드 PNG(1200×600)를 만든다.
 *
 * Cloudflare 무료 요금제는 요청마다 CPU를 10ms만 준다. 카드를 통째로 압축하면 넘칠 수 있어서,
 * 바뀌지 않는 위아래 줄은 미리 압축한 IDAT 조각을 그대로 쓰고 숫자와 한마디가 들어가는 띠만
 * 압축하지 않은 조각으로 새로 만든다.
 *
 * card.bin = [PNG 머리 + 위쪽 IDAT][띠의 바탕 픽셀][아래쪽 IDAT][글자 조각]. 크기와 위치는 card.json에 있다.
 * 픽셀은 팔레트 번호이고, 줄마다 앞에 PNG 필터 바이트가 하나 있다.
 */
import bin from './card.bin';
import art from './card.json';
import { clock } from '../assets/receipt/story.js';

const all = new Uint8Array(bin);
const cut = (() => { let at = 0; return n => all.subarray(at, at += n); })();
const HEAD = cut(art.head), BAND = cut(art.band), TAIL = cut(art.tail), INK = cut(all.length - art.head - art.band - art.tail);
const STRIDE = 1201, MOD = 65521;

function drawBand(s) {
  const out = BAND.slice();
  const at = y => (y - art.from) * STRIDE + 1;
  function stamp(key, cx, cy, width, height) {
    const [offset, sw, sh] = art.sprites[key], w = Math.round(width), h = Math.round(height);
    const left = Math.round(cx - w / 2), top = Math.round(cy - h / 2);
    for (let j = 0; j < h; j++) {
      const row = offset + Math.floor((j + .5) * sh / h) * sw, base = at(top + j) + left;
      for (let i = 0; i < w; i++) {
        const a = INK[row + Math.floor((i + .5) * sw / w)];
        if (!a) continue;
        const v = out[base + i];
        out[base + i] = ((v === 64 ? 55 : v) * (32 - a) + 16) >> 5;
      }
    }
  }
  function block(x, y, w, h) {
    const l = Math.round(x - w / 2), t = Math.round(y - h / 2);
    for (let dy = 0; dy < Math.round(h); dy++) { const i = at(t + dy) + l; out.fill(0, i, i + Math.round(w)); }
  }
  function numbers(text, y, max, em, heavy) {
    const units = [...text].map(k => {
      const col = '0123456789시간분−+'.indexOf(k);
      return [col, k === ' ' ? .22 : col > 12 ? .84 : col > 9 ? .982 : .645];
    });
    const total = units.reduce((n, m) => n + m[1], 0);
    em = Math.min(max / total, em);
    let x = 614 - total * em;
    for (let i = heavy ? 257 : 226; i < x - 23; i += 17) block(i, y, 4, 4);
    for (const [k, unit] of units) {
      const mid = x + em * unit / 2;
      if (k >= 13) {
        block(mid, y, em * .69, em * .15);
        if (k === 14) block(mid, y, em * .15, em * .69);
      } else if (k >= 0) {
        const w = (k === 1 ? .39 : k >= 10 ? .918 : .58) * em, h = (k > 9 ? .965 : .87) * em;
        stamp('n' + k, mid, y, w, h);
        if (heavy) stamp('n' + k, mid - 1.35, y, w, h);
      }
      x += unit * em;
    }
  }
  numbers(clock(s.a), 280, 354, 50, false);
  numbers(clock(s.b), 358, 354, 50, false);
  numbers(s.delta, 476, 363, 73, true);
  if (s.diff === -1) stamp('orig', 913, 327, 407, 166);
  else s.lines.forEach((sentence, row) => {
    const unit = k => k === ' ' ? 18 : art.advance[k];
    const len = [...sentence].reduce((sum, k) => sum + unit(k), 0), z = Math.min(1.12, 395 / len);
    let left = 907 - z * len / 2;
    for (const [i, k] of [...sentence].entries()) {
      const wide = unit(k) * z;
      if (k !== ' ') stamp(k, left + wide / 2 + (unit(k) < 34 ? 4 : 0), 292 + row * 69 + Math.sin(i * 1.48) * 2.1, 70 * z, 77 * Math.min(z, 1.04));
      left += wide;
    }
  });
  return out;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let v = n;
  for (let i = 0; i < 8; i++) v = v & 1 ? (v >>> 1) ^ 0xedb88320 : v >>> 1;
  return v;
});
/* 길이 n인 조각의 틀을 만들고, 내용을 채운 뒤 검사값을 적는다 */
function chunk(type, n, fill) {
  const out = new Uint8Array(n + 12), view = new DataView(out.buffer);
  view.setUint32(0, n);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  fill(out.subarray(8, 8 + n));
  let c = 0xffffffff;
  for (let i = 4; i < n + 8; i++) c = (c >>> 8) ^ CRC[(c ^ out[i]) & 255];
  view.setUint32(n + 8, ~c >>> 0);
  return out;
}

export function png(s) {
  const band = drawBand(s), MAX = 65535, blocks = Math.ceil(band.length / MAX);
  const middle = chunk('IDAT', band.length + blocks * 5, to => {
    for (let i = 0, p = 0; i < band.length; i += MAX) {
      const part = band.subarray(i, i + MAX), n = part.length;
      to.set([0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255], p); /* 압축하지 않은 deflate 블록 */
      to.set(part, p + 5);
      p += n + 5;
    }
  });
  /* 세 부분의 adler32를 이어 붙인다 */
  let [x, y] = art.topAdler;
  for (let i = 0; i < band.length;) {
    for (const end = Math.min(i + 3800, band.length); i < end; i++) { x += band[i]; y += x; }
    x %= MOD; y %= MOD;
  }
  const [bx, by] = art.bottomAdler;
  y = (y + by + art.bottomSize % MOD * (x + MOD - 1)) % MOD;
  x = (x + bx + MOD - 1) % MOD;
  const parts = [HEAD, middle, TAIL, chunk('IDAT', 4, to => to.set([y >> 8, y & 255, x >> 8, x & 255])), chunk('IEND', 0, () => {})];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
