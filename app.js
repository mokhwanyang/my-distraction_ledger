(() => {
  'use strict';
  const ROWS = 8, MAX = 1440, PREFIX = 'my-distraction_ledger:v1:';
  const NAMES = ['첫날', '다음 날'];
  const $ = id => document.getElementById(id);
  const body = document.body;

  /* ── 날짜: 기기 현지 기준 YYYY-MM-DD ── */
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const shift = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  /* 하루는 새벽 5시에 바뀐다고 보고, 그날과 전날 기록만 남긴다 */
  const CLEAN_HOUR = 5;
  const keepFrom = () => { const d = new Date(); d.setHours(d.getHours() - CLEAN_HOUR); return shift(iso(d), -1); };
  const okDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && s >= '2000-01-01' && s <= '9999-12-30' && iso(toDate(s)) === s;

  /* ── 저장: 날짜마다 한 칸 ── */
  const mem = new Map(), dirty = new Set();
  const blankRow = () => ({ t: '', p: '', w: '', h: '', m: '' }); /* p: 오전 am / 오후 pm, h·m: 쓴 시간과 분 */
  const isBlank = r => !(r.t.trim() || r.w.trim() || r.h.trim() || r.m.trim());
  const isEmptyDay = d => !d.zero && d.rows.every(isBlank);
  function parse(raw) {
    const day = { rows: Array.from({ length: ROWS }, blankRow), zero: false };
    try {
      const o = JSON.parse(raw);
      if (o && Array.isArray(o.rows)) {
        day.rows.forEach((r, i) => { for (const k in r) if (typeof o.rows[i]?.[k] === 'string') r[k] = o.rows[i][k]; });
        /* 오전·오후가 없던 때의 24시간 기록(23:00)도 오후 11:00로 읽는다 */
        day.rows.forEach(r => {
          if (r.p !== 'am' && r.p !== 'pm') r.p = /^\s*12/.test(r.t) ? 'pm' : r.t.trim() ? 'am' : '';
          const at = readTime(r.t, r.p);
          if (at) { r.t = at.t; r.p = at.p; }
          carry(r); /* 분만 적던 때의 90분은 1시간 30분으로 읽는다 */
        });
        day.zero = o.zero === true && day.rows.every(isBlank);
      }
    } catch { /* 읽을 수 없는 기록은 빈 날로 본다 */ }
    return day;
  }
  function load(date) {
    if (!mem.has(date)) {
      let raw = null;
      try { raw = localStorage.getItem(PREFIX + date); } catch { showSave(false); }
      mem.set(date, parse(raw));
    }
    return mem.get(date);
  }
  /* 아직 오지 않은 날은 빈 날로 보여 준다. 예전에 미리 적어 둔 기록은 지우지 않고 그날이 되면 꺼낸다 */
  const isFuture = date => date > today();
  const view = date => isFuture(date) ? parse(null) : load(date);
  function save(date) {
    dirty.add(date);
    queue(date);
    try {
      for (const d of [...dirty]) {
        const day = mem.get(d);
        if (isEmptyDay(day)) localStorage.removeItem(PREFIX + d);
        else localStorage.setItem(PREFIX + d, JSON.stringify(day));
        dirty.delete(d);
      }
      showSave(true);
    } catch { showSave(false); }
  }
  function showSave(ok) {
    const text = ok ? '' : '지금은 저장이 안 돼요. 적은 내용은 그대로 있지만, 새로고침하면 사라질 수 있어요.';
    if ($('fail').textContent !== text) $('fail').textContent = text;
    $('save').classList.toggle('off', !ok);
  }
  function hasAnyRecord() {
    try {
      return Object.keys(localStorage).some(k => k.startsWith(PREFIX) && !isEmptyDay(parse(localStorage.getItem(k))));
    } catch { showSave(false); return false; }
  }

  /* ── 저장 동의: 체크하기 전에는 기록면을 열지 않는다. 저장 방식이 바뀌면 v를 올려 다시 묻는다 ── */
  const AGREE = 'my-distraction_ledger:agree:v2'; /* v2: 시트로 보내는 것까지 동의 */
  let agreed = false;
  const readAgree = () => { try { return localStorage.getItem(AGREE) === 'yes'; } catch { return false; } };
  function setAgree(yes) {
    agreed = yes;
    $('agree').checked = yes;
    $('next').hidden = !yes;
    body.dataset.agreed = yes ? 'yes' : 'no';
  }
  $('agree').addEventListener('change', () => {
    setAgree($('agree').checked);
    try { agreed ? localStorage.setItem(AGREE, 'yes') : localStorage.removeItem(AGREE); } catch { showSave(false); }
    if (agreed) showForget(''); else forget();
  });
  /* 시트가 지웠다고 답한 뒤에만 지웠다고 말한다 */
  function showForget(state) {
    $('forget').textContent = state && '기록 전송을 껐어요. ' + { off: '', wait: '보낸 기록을 지우는 중이에요.', done: '보낸 기록을 지웠어요.',
      fail: '보낸 기록은 아직 지우지 못했어요. 이 창을 열어 두거나 다음에 다시 열면 이어서 지울게요.' }[state];
  }

  /* ── 시트로 보내기: 동의한 뒤 적거나 고친 날만. 못 보낸 날은 기억했다가 다시 보낸다 ── */
  const SHEET = 'https://script.google.com/macros/s/AKfycbzlVmShrNSIPDR89G5IAR2Mj_DoBEqiKGn3huTWKlvRiFAQnz4FebzF6SGotyd1-dsi/exec'; /* 앱 스크립트 웹 앱 주소(/exec). 비어 있으면 보내지 않는다 */
  const VISITOR = 'my-distraction_ledger:visitor', UNSENT = 'my-distraction_ledger:unsent', FORGET = 'my-distraction_ledger:forget';
  const recall = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const keep = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막히면 보내지도 않는다 */ } };
  let sending = false, sendTimer = 0;
  const flushIn = ms => { clearTimeout(sendTimer); sendTimer = setTimeout(flush, ms); };
  function queue(date) {
    if (!SHEET || !agreed) return;
    keep(UNSENT, [...new Set([...recall(UNSENT) || [], date])]);
    flushIn(4000);
  }
  /* 동의를 거두면 시트에 있는 기록도 지워 달라고 한다 */
  function forget() {
    const id = recall(VISITOR);
    keep(UNSENT, null);
    showForget(id || recall(FORGET) ? 'wait' : 'off');
    if (!id) return flushIn(0);
    keep(FORGET, [...recall(FORGET) || [], id]);
    keep(VISITOR, null);
    flushIn(0);
  }
  /* 내역과 시간을 다 적은 줄만 보낸다 */
  function rowsToSend(date) {
    const day = load(date);
    if (day.zero) return [{ n: 0, at: '', what: '(딴짓 0분으로 기록)', min: 0 }];
    return day.rows.map((r, i) => {
      const at = readTime(r.t, halfOf(day, i));
      return { n: i + 1, at: at ? `${HALF[at.p]} ${at.t}` : '', what: r.w.trim(), min: readSpent(r).value };
    }).filter(r => r.what && r.min);
  }
  async function post(data) {
    const res = await fetch(SHEET, { method: 'POST', body: JSON.stringify(data), keepalive: true, signal: AbortSignal.timeout(40000) });
    if (!(await res.json()).ok) throw new Error('시트가 받지 않음');
  }
  async function flush() {
    if (!SHEET || sending) return;
    sending = true;
    try {
      for (;;) {
        const gone = recall(FORGET)?.[0], date = recall(UNSENT)?.find(d => !isFuture(d)); /* 미래 기록은 그날이 되면 보낸다 */
        if (gone) {
          await post({ id: gone, forget: true });
          const left = (recall(FORGET) || []).filter(id => id !== gone);
          keep(FORGET, left.length ? left : null);
          if (!agreed && !left.length) showForget('done');
        } else if (agreed && date) {
          if (!recall(VISITOR)) keep(VISITOR, crypto.randomUUID());
          const rows = rowsToSend(date);
          await post({ id: recall(VISITOR), date, rows });
          /* 보내는 사이에 고쳤으면 한 번 더 보낸다 */
          if (JSON.stringify(rowsToSend(date)) === JSON.stringify(rows)) {
            const left = (recall(UNSENT) || []).filter(d => d !== date);
            keep(UNSENT, left.length ? left : null);
          }
        } else break;
      }
    } catch {
      if (!agreed && recall(FORGET)) showForget('fail');
      flushIn(60000);
    }
    sending = false;
    sweep();
  }

  /* ── 새벽 5시 정리: 이 브라우저에서만 지운다. 시트에는 알리지 않으므로 보낸 기록은 남는다 ── */
  const SETTLED = 'my-distraction_ledger:settled';
  function sweep() {
    const from = keepFrom(), waiting = recall(UNSENT) || [];
    let keys = [];
    try { keys = Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => k.slice(PREFIX.length)); } catch { /* 저장이 막힌 브라우저 */ }
    /* 아직 못 보낸 날을 지우면 빈 날로 보내져 시트에서도 사라진다. 보낸 뒤에 지운다 */
    const old = [...new Set([...keys, ...mem.keys()])].filter(d => okDate(d) && d < from && !waiting.includes(d));
    for (const d of old) {
      /* 어제 결산에 쓸 그저께 합계만 남긴다 */
      const sum = readDay(load(d));
      if (d === shift(from, -1) && sum.state === 'done') keep(SETTLED, { date: d, total: sum.total });
      if (undo?.date === d) hideToast();
      mem.delete(d); dirty.delete(d);
      try { localStorage.removeItem(PREFIX + d); } catch { /* 다음에 다시 지운다 */ }
    }
    if (recall(SETTLED)?.date < shift(from, -1)) keep(SETTLED, null);
    if (first < from) goDate(shift(today(), -1)); else if (old.length) fill();
  }
  function everyDayAt(hour, work) {
    const next = new Date();
    next.setHours(hour, 0, 1, 0);
    if (next <= new Date()) next.setDate(next.getDate() + 1);
    setTimeout(() => { work(); everyDayAt(hour, work); }, next - new Date());
  }
  /* 자정이 지나면 잠가 둔 내일 칸을 연다 */
  function newDay() { fill(); flush(); }

  /* 새로고침하면 보던 날짜로, 날이 바뀌면 다시 어제·오늘로 */
  const VIEW = PREFIX + 'view';
  let first = shift(today(), -1);
  try {
    const [seen, date] = (sessionStorage.getItem(VIEW) || '').split('|');
    if (seen === today() && okDate(date) && date >= keepFrom() && !isFuture(date)) first = date;
  } catch { /* 보던 날짜만 잊는다 */ }
  const dateOf = i => shift(first, i);

  /* ── 한 줄 읽기 ── */
  function readMinutes(s) {
    s = s.trim();
    if (!s) return { empty: true };
    if (/^[-−–]/.test(s)) return { error: '시간은 음수로 적을 수 없어요. 1분부터 적어 주세요.' };
    if (/^\d*[.,]\d*$/.test(s)) return { error: '쉼표나 소수점 없이 적어 주세요. 1시간 반이면 1시간 30분이에요.' };
    if (!/^\d+$/.test(s)) return { error: '숫자만 적어 주세요.' };
    const n = Number(s);
    if (n === 0) return { error: '1분부터 적어 주세요. 딴짓이 없던 날은 줄을 비우면 0분으로 기록할 수 있어요.' };
    if (n > MAX) return { error: '하루는 1,440분이에요. 그 안에서 적어 주세요.' };
    return { value: n };
  }
  /* 시간 칸과 분 칸을 합쳐 분으로. 한쪽만 적어도 된다 */
  function readSpent(r) {
    const h = r.h.trim(), m = r.m.trim();
    if (!m && !Number(h || 0)) return { empty: true };
    for (const s of [h, m]) {
      const one = s && Number(s) !== 0 ? readMinutes(s) : {};
      if (one.error) return one;
    }
    return readMinutes(String(Number(h) * 60 + Number(m)));
  }
  /* 60분이 넘으면 시간 칸으로 올린다 */
  function carry(r) {
    const { value } = readSpent(r);
    if (!value || Number(r.m) < 60) return false;
    r.h = String(Math.floor(value / 60));
    r.m = value % 60 ? String(value % 60) : '';
    return true;
  }
  const spentText = n => [n >= 60 && `${Math.floor(n / 60)}시간`, n % 60 && `${n % 60}분`].filter(Boolean).join(' ');
  /* 11:30, 1130, 11시 반, 오후 11시, 23:30을 모두 받아 12시간제로 맞춘다 */
  function readTime(s, p) {
    s = s.trim();
    let h, m, x;
    if ((x = /^(오전|오후)\s*/.exec(s))) { p = x[1] === '오전' ? 'am' : 'pm'; s = s.slice(x[0].length); }
    if ((x = /^(\d{1,2})(?::(\d{0,2}))?$/.exec(s))) [h, m] = [x[1], x[2] || 0];
    else if ((x = /^(\d{1,2})(\d\d)$/.exec(s))) [h, m] = [x[1], x[2]];
    else if ((x = /^(\d{1,2})시\s*(?:(\d{1,2})분?|(반))?$/.exec(s))) [h, m] = [x[1], x[3] ? 30 : x[2] || 0];
    else return null;
    h = +h; m = +m;
    if (h > 23 || m > 59) return null;
    if (h > 12) p = 'pm';
    if (h === 0) p = 'am';
    return { t: `${h % 12 || 12}:${pad(m)}`, p: p || 'am' };
  }
  const HALF = { am: '오전', pm: '오후' };
  /* 고르지 않은 줄은 바로 윗줄의 오전·오후를 따른다 */
  const halfOf = (day, r) => { for (let i = r; i >= 0; i--) if (day.rows[i].p) return day.rows[i].p; return 'am'; };
  function readDay(day) {
    let total = 0, filled = 0;
    const bad = [];
    day.rows.forEach((r, i) => {
      if (isBlank(r)) return;
      const min = readSpent(r), what = !!r.w.trim();
      if (what && min.value) { total += min.value; filled++; } else bad.push({ i, wrong: !!min.error });
    });
    const state = bad.length ? 'partial' : filled || day.zero ? 'done' : 'empty';
    return { total, bad, state, shown: filled > 0 || day.zero };
  }

  /* ── 기록면 만들기 ── */
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const k in props) k in n ? n[k] = props[k] : n.setAttribute(k, props[k]);
    n.append(...kids);
    return n;
  };
  const wave = c => el('div', { className: 'wave ' + c });
  const pages = [0, 1].map(i => {
    const ui = { rows: [] };
    ui.h = el('h2', { id: 'h-' + i, tabIndex: -1 }, NAMES[i]);
    ui.date = el('div', { className: 'date' });
    ui.dateText = el('span', { style: 'display:contents' });
    ui.date.append(ui.dateText);
    if (i === 0) {
      ui.pick = el('input', { type: 'date', min: '2000-01-01', max: '9999-12-30', 'aria-label': '첫날 날짜 바꾸기. 다음 날은 하루 뒤로 맞춰져요' });
      ui.pick.addEventListener('click', () => { try { ui.pick.showPicker(); } catch { /* 직접 입력 */ } });
      ui.pick.addEventListener('change', () => { if (okDate(ui.pick.value) && ui.pick.value >= keepFrom() && !isFuture(ui.pick.value)) goDate(ui.pick.value); });
      ui.pick.addEventListener('blur', () => { ui.pick.value = first; });
      ui.date.append(ui.pick);
    }
    const tbody = el('tbody');
    for (let r = 0; r < ROWS; r++) {
      const id = `msg-${i}-${r}`;
      const t = el('input', { className: 'time', type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 8, enterKeyHint: 'next' });
      const p = el('button', { type: 'button', className: 'half-day' });
      const w = el('textarea', { rows: 1, maxLength: 60, autocomplete: 'off', enterKeyHint: 'next' });
      const m = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 8, enterKeyHint: 'next' });
      const h = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 4, enterKeyHint: 'next' });
      const hBox = el('label', {}, h, el('span', {}, '시간')), mBox = el('label', {}, m, el('span', {}, '분'));
      const cell = el('div', { className: 'min-cell' }, hBox, mBox);
      const del = el('button', { type: 'button', className: 'del', hidden: true }, '×');
      const msgCell = el('td', { colSpan: 3, id });
      const msg = el('tr', { className: 'msg', hidden: true }, msgCell);
      const tr = el('tr', {}, el('td', {}, el('div', { className: 'time-cell' }, p, t)), el('td', {}, w), el('td', {}, cell), el('td', { className: 'c-del' }, del));
      const row = { t, p, w, h, m, hBox, mBox, cell, del, tr, msg, msgCell, active: false };
      ui.rows.push(row);
      tbody.append(tr, msg);
      for (const k of ['t', 'w', 'h', 'm']) {
        row[k].addEventListener('input', () => onInput(i, r, k));
        row[k].addEventListener('keydown', e => {
          if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          (k === 't' ? w : k === 'w' ? h : k === 'h' ? m : ui.rows[r + 1]?.t)?.focus();
        });
      }
      t.addEventListener('change', () => {
        const day = load(dateOf(i)), at = readTime(t.value, halfOf(day, r));
        if (at && (at.t !== t.value || at.p !== day.rows[r].p)) { t.value = at.t; day.rows[r].p = at.p; onInput(i, r, 't'); }
      });
      m.addEventListener('change', () => { if (carry(load(dateOf(i)).rows[r])) { save(dateOf(i)); fill(); } });
      t.parentNode.addEventListener('click', e => { if (e.target === t.parentNode) t.focus(); });
      p.addEventListener('click', () => {
        const day = load(dateOf(i));
        day.rows[r].p = halfOf(day, r) === 'am' ? 'pm' : 'am';
        save(dateOf(i)); paint();
      });
      tr.addEventListener('focusin', () => { row.active = true; });
      tr.addEventListener('focusout', e => { if (!tr.contains(e.relatedTarget)) { row.active = false; paint(); } });
      del.addEventListener('click', () => removeRow(i, r));
    }
    const head = el('tr', {}, ...[['c-time', '몇 시쯤'], ['', '딴짓 내역'], ['c-min', '쓴 시간']].map(([c, s]) => el('th', { className: c, scope: 'col' }, s)),
      el('td', { className: 'c-del' }));
    const table = el('table', { className: 'log' }, el('thead', {}, head), tbody);
    table.setAttribute('aria-labelledby', 'h-' + i);
    ui.sum = el('b');
    ui.zero = el('button', { type: 'button', className: 'zero' });
    ui.zero.addEventListener('click', () => {
      const day = load(dateOf(i));
      if (!day.rows.every(isBlank)) return;
      day.zero = !day.zero;
      save(dateOf(i)); paint();
    });
    ui.note = el('p', { className: 'note', hidden: true }, '하루 1,440분을 넘었어요. 겹쳐 적은 시간이 있는지 한번 봐 주세요.');
    ui.note.setAttribute('role', 'status');
    const foot = el('div', { className: 'foot' });
    if (i === 0) foot.append(el('div', { className: 'quote' }, el('img', { className: 'cat', src: './assets/miro.png', alt: '미로' }), el('img', { className: 'says', src: './assets/miro-says.png', alt: '내일은 딱 1분만 덜 해 볼까?' })));
    foot.append(ui.zero, el('div', { className: 'sum' }, '합계', ui.sum, '분'));
    const inner = el('div', { className: 'day' }, wave(''),
      el('div', { className: 'day-head' }, ui.h, ui.date, el('div', { className: 'print', ariaHidden: 'true' }, wave('thin'), '딴짓 기입장')),
      table, foot);
    inner.append(ui.note);
    if (i === 1) {
      ui.lost = [el('dd'), el('dd')];
      ui.gainName = el('dt'); ui.gain = el('dd');
      ui.both = el('dl', { className: 'both' }, ...NAMES.map((n, k) => el('div', {}, el('dt', {}, n + ' 버린 시간'), ui.lost[k])),
        el('div', { className: 'gain' }, ui.gainName, ui.gain));
      ui.result = el('div', { className: 'result' });
      const settle = el('div', { className: 'settle' }, ui.both, ui.result);
      ui.result.setAttribute('role', 'status');
      ui.card = el('button', { type: 'button', className: 'quiet', hidden: true }, '결과 이미지 저장');
      ui.receipt = el('button', { type: 'button', className: 'main receipt-open', hidden: true }, '영수증 뽑기');
      ui.link = el('button', { type: 'button', className: 'quiet' }, '링크 공유하기');
      ui.card.addEventListener('click', openCard);
      ui.receipt.addEventListener('click', openReceipt);
      ui.link.addEventListener('click', shareLink);
      inner.append(settle, el('div', { className: 'share' }, ui.receipt, ui.card, ui.link), wave('flip'));
    }
    $(i ? 'p3' : 'p2').append(inner);
    return ui;
  });

  /* ── 입력·삭제 ── */
  let undo = null, toastTimer = 0;
  function onInput(i, r, k) {
    const date = dateOf(i), day = load(date), field = pages[i].rows[r][k];
    if (k === 'w' && /[\r\n]/.test(field.value)) field.value = field.value.replace(/[\r\n]+/g, ' ');
    if (k === 't' && field.value.trim() && !day.rows[r].p) day.rows[r].p = halfOf(day, r);
    day.rows[r][k] = field.value;
    if (!isBlank(day.rows[r])) day.zero = false;
    if (undo && undo.date === date && undo.r === r) hideToast();
    save(date); paint(true);
  }
  function removeRow(i, r) {
    const date = dateOf(i), day = load(date);
    undo = { date, r, row: day.rows[r] };
    day.rows[r] = blankRow();
    pages[i].rows[r].active = false;
    save(date); fill();
    $('toast').hidden = false;
    $('toast-text').textContent = `${r + 1}번째 줄을 지웠어요`;
    $('undo').focus({ preventScroll: true });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 10000);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    if (undo && $('toast').contains(document.activeElement)) {
      const i = undo.date === dateOf(1) ? 1 : 0;
      pages[i].h.focus({ preventScroll: true });
    }
    undo = null;
    $('toast').hidden = true;
  }
  $('undo').addEventListener('click', () => {
    if (undo) {
      const day = load(undo.date);
      if (isBlank(day.rows[undo.r])) { day.rows[undo.r] = undo.row; day.zero = false; }
      save(undo.date); fill();
    }
    hideToast();
  });

  /* ── 그리기: fill은 칸 값까지, paint는 계산과 표시만 ── */
  function fill() {
    pages.forEach((ui, i) => {
      const day = view(dateOf(i));
      ui.rows.forEach((row, r) => { for (const k of ['t', 'w', 'h', 'm']) if (row[k].value !== day.rows[r][k]) row[k].value = day.rows[r][k]; });
    });
    paint();
  }
  const set = (n, k, v) => { if (n[k] !== v) n[k] = v; };
  const num = n => n.toLocaleString('ko-KR');
  const verdict = (a, b) => {
    const diff = a.total - b.total;
    return diff > 0 ? `${num(diff)}분 아꼈다!` : diff < 0 ? `${num(-diff)}분 더 썼다` : '첫날과 같았다';
  };
  let lastResult = null, resultTimer = 0;
  function paint(typing = false) {
    const now = today();
    const read = pages.map((ui, i) => {
      const date = dateOf(i), d = toDate(date), day = view(date), sum = readDay(day), locked = isFuture(date);
      const label = `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
      if (ui.shownDate !== date + now) {
        ui.shownDate = date + now;
        const year = d.getFullYear() !== toDate(now).getFullYear() ? [el('small', {}, `${d.getFullYear()}년`)] : [];
        const tag = date === now ? '오늘' : date === shift(now, -1) ? '어제' : '';
        ui.dateText.replaceChildren(...year, el('b', {}, String(d.getMonth() + 1)), '월', el('b', {}, String(d.getDate())), '일',
          el('b', {}, '일월화수목금토'[d.getDay()]), '요일', ...(tag ? [el('small', {}, tag)] : []));
        ui.rows.forEach((row, r) => {
          const at = `${NAMES[i]} ${label} ${r + 1}번째 줄`;
          row.t.setAttribute('aria-label', `${at}, 몇 시쯤, 선택`);
          row.at = at;
          row.w.setAttribute('aria-label', `${at}, 딴짓 내역`);
          row.h.setAttribute('aria-label', `${at}, 쓴 시간, 시간`);
          row.m.setAttribute('aria-label', `${at}, 쓴 시간, 분`);
          row.del.setAttribute('aria-label', `${at} 지우기`);
        });
      }
      const empty = day.rows.every(isBlank);
      ui.rows.forEach((row, r) => {
        const v = day.rows[r], blank = isBlank(v), min = readSpent(v);
        for (const k of ['t', 'p', 'w', 'h', 'm']) set(row[k], 'disabled', locked);
        const needW = !blank && !v.w.trim() && !row.active, needM = !blank && min.empty && !row.active;
        const badT = !!v.t.trim() && !readTime(v.t), half = halfOf(day, r);
        set(row.p, 'textContent', HALF[half]);
        row.p.setAttribute('aria-label', `${row.at}, 지금 ${HALF[half]}. 누르면 ${half === 'am' ? '오후로' : '오전으로'} 바꿔요`);
        row.p.classList.toggle('faint', !v.t.trim());
        row.w.classList.toggle('todo', needW);
        row.cell.classList.toggle('todo', !!(needM || min.error));
        row.hBox.classList.toggle('has', !!v.h.trim());
        row.mBox.classList.toggle('has', !!v.m.trim());
        row.t.classList.toggle('todo', badT);
        set(row.w, 'placeholder', locked ? (r === 0 ? '내일 여기서 이어 써요' : '') : needW ? '무슨 딴짓이었나요?' : empty && !day.zero && r === 0 && i === 0 ? '첫 줄 쓰기' : '');
        set(row.m, 'placeholder', needM ? '몇' : '');
        const text = [min.error, badT && '시각은 730이나 7:30처럼 적어 주세요. 기억나지 않으면 비워도 돼요.'].filter(Boolean).join(' ');
        set(row.msgCell, 'textContent', text);
        set(row.msg, 'hidden', !text);
        for (const [f, wrong, described] of [[row.t, badT, badT], [row.w, needW, false], [row.h, !!min.error, !!min.error], [row.m, needM || !!min.error, !!min.error]]) {
          f.setAttribute('aria-invalid', String(wrong));
          described ? f.setAttribute('aria-describedby', row.msgCell.id) : f.removeAttribute('aria-describedby');
        }
        set(row.del, 'hidden', blank);
        row.tr.classList.toggle('last', r === ROWS - 1 && !text);
        row.msg.classList.toggle('last', r === ROWS - 1);
        if (!CSS.supports('field-sizing', 'content') && row.w.offsetParent) {
          row.w.style.height = 'auto';
          row.w.style.height = row.w.scrollHeight + 'px';
        }
      });
      set(ui.sum, 'textContent', sum.shown ? num(sum.total) : '—');
      ui.zero.classList.toggle('off', !empty || locked);
      ui.zero.setAttribute('aria-pressed', String(day.zero));
      set(ui.zero, 'textContent', day.zero ? '✓ 0분으로 기록했어요' : '딴짓 0분으로 기록');
      set(ui.note, 'hidden', sum.total <= MAX);
      return sum;
    });
    set(pages[0].pick, 'min', keepFrom());
    set(pages[0].pick, 'max', now);
    if (document.activeElement !== pages[0].pick) set(pages[0].pick, 'value', first);
    set($('to-today'), 'hidden', first === shift(now, -1));
    paintYesterday(now);
    paintResult(read, now, typing);
    set(pages[1].receipt, 'disabled', read.some(s => s.total > MAX)); /* 하루를 넘긴 합계로는 뽑지 않는다. 이유는 그날 아래 안내에 나온다 */
  }
  /* 날이 바뀌면 화면은 새 어제·오늘로 넘어가므로, 어제 확정된 결산을 한 줄로 알려 준다 */
  function paintYesterday(now) {
    const from = shift(now, -2), b = readDay(load(shift(now, -1))), left = recall(SETTLED);
    /* 그저께 기록은 5시에 지워지므로, 그 뒤에는 남겨 둔 합계로 견준다 */
    const whole = from >= keepFrom(), a = whole ? readDay(load(from)) : left?.date === from ? { total: left.total, state: 'done' } : { state: 'empty' };
    const ready = first === shift(now, -1) && a.state === 'done' && b.state === 'done';
    const text = ready ? verdict(a, b) : '';
    set($('yesterday'), 'hidden', !ready);
    set($('yesterday'), 'disabled', !whole);
    if ($('yesterday').dataset.v !== text + whole) {
      $('yesterday').dataset.v = text + whole;
      $('yesterday').replaceChildren('어제 결산', el('b', {}, text), ...(whole ? [el('u', {}, '펼쳐 보기')] : []));
    }
  }
  $('yesterday').addEventListener('click', () => { goDate(shift(today(), -2)); pages[1].result.scrollIntoView({ block: 'center' }); pages[1].h.focus({ preventScroll: true }); });
  /* 이틀을 견준 결과. kind: wait 아직 / now 중간 집계 / stamp 확정 */
  function judge(a, b, now) {
    const part = [a, b].findIndex(s => s.state === 'partial');
    let text, kind = 'wait', more = '';
    const diff = a.total - b.total;
    if (part >= 0) {
      const { i, wrong } = [a, b][part].bad[0];
      text = `${NAMES[part]} ${i + 1}번째 줄${wrong ? '의 시간을 다시 봐 주세요' : '을 마저 적으면 비교해 줄게요'}`;
    }
    else if (a.state === 'empty' && b.state === 'empty') text = '이틀을 적으면 여기서 비교해 줄게요';
    else if (a.state === 'empty') text = '첫날 기록을 기다리는 중';
    else if (isFuture(dateOf(1))) text = '내일 이어서 적으면 여기서 비교해 줄게요';
    else if (b.state === 'empty') text = '다음 날 기록을 기다리는 중';
    else if (dateOf(1) >= now && !load(dateOf(1)).zero) {
      /* 아직 끝나지 않은 날은 중간 집계만. 0분은 직접 확정한 것이라 바로 결산한다 */
      kind = 'now';
      text = diff > 0 ? `지금까지 ${num(diff)}분 덜 썼어요` : diff < 0 ? `지금까지 ${num(-diff)}분 더 썼어요` : '지금까지 첫날과 같아요';
      more = '이날이 지나면 도장을 찍어 줄게요';
    } else {
      kind = 'stamp';
      text = verdict(a, b);
    }
    return { text, kind, more, gain: gainOf(kind, diff) };
  }
  const gainOf = (kind, diff) => kind === 'wait' ? { name: '아낀 시간', value: '—' }
    : { name: (kind === 'now' ? '지금까지 ' : '') + (diff < 0 ? '더 버린 시간' : '아낀 시간'), value: (diff > 0 ? '+' : '') + num(Math.abs(diff)) + '분' };
  function paintResult([a, b], now, typing) {
    const ui = pages[1], show = s => s.shown ? num(s.total) + '분' : '—';
    const both = show(a) + show(b);
    if (ui.both.dataset.v !== both) {
      ui.both.dataset.v = both;
      ui.lost.forEach((n, i) => { n.textContent = show([a, b][i]); });
    }
    const { text, kind, more, gain } = judge(a, b, now);
    /* 숫자를 치는 도중에는 결과를 바꾸지 않고, 손을 멈추거나 줄을 벗어나면 보여 준다 */
    clearTimeout(resultTimer);
    if (text === lastResult) return;
    const write = () => {
      lastResult = text;
      ui.result.className = 'result ' + kind;
      ui.card.hidden = ui.receipt.hidden = kind === 'wait';
      ui.gainName.textContent = gain.name; ui.gain.textContent = gain.value;
      ui.result.replaceChildren(el('img', { src: './assets/miro.png', alt: '' }), el('span', {}, text, ...(more ? [el('small', {}, more)] : [])));
    };
    typing ? resultTimer = setTimeout(write, 800) : write();
  }

  function goDate(date) {
    first = date;
    try { sessionStorage.setItem(VIEW, `${today()}|${date}`); } catch { /* 보던 날짜만 잊는다 */ }
    fill();
  }
  $('to-today').addEventListener('click', () => { goDate(shift(today(), -1)); pages[0].h.focus({ preventScroll: true }); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else { sweep(); newDay(); } });
  /* 다른 탭에서 고친 기록을 따라간다 */
  addEventListener('storage', e => {
    if (e.key === null || e.key === AGREE) {
      setAgree(readAgree());
      if (!agreed && body.dataset.state === 'ledger') { $('card').close(); $('receipt').close(); go('guide'); }
    }
    if (e.key === null) { mem.forEach((_, d) => { if (!dirty.has(d)) mem.delete(d); }); fill(); return; }
    if (!e.key.startsWith(PREFIX)) return;
    const d = e.key.slice(PREFIX.length);
    if (!dirty.has(d)) { mem.delete(d); fill(); }
  });

  /* ── 결과 이미지: 이 기기 안에서 그린다. 그림은 어디로도 보내지 않는다 ── */
  const SITE = document.querySelector('link[rel=canonical]').href;
  const touch = matchMedia('(pointer: coarse)').matches;
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const SANS = '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';
  let card = null, drawing = 0;
  const picture = src => new Promise((ok, no) => { const n = new Image(); n.onload = () => ok(n); n.onerror = no; n.src = src; });

  async function drawCard(detail) {
    const days = [0, 1].map(i => {
      const date = dateOf(i), d = toDate(date), day = view(date);
      return { date, name: NAMES[i], label: `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`,
        ...readDay(day), rows: detail ? day.rows.map((r, n) => ({ ...r, half: HALF[halfOf(day, n)] })).filter(r => !isBlank(r)) : [] };
    });
    const { text, kind, gain } = judge(days[0], days[1], today());
    if (kind === 'wait') throw new Error('결산 전');
    const [cat] = await Promise.all([picture('./assets/miro.png'), document.fonts.load('40px Hand', '가0')]);
    const W = 1080, ROW = 58, DAY = 138, TOP = 268, lines = days[0].rows.length + days[1].rows.length;
    const listed = lines ? lines * ROW + 56 : 0;
    const H = Math.max(1350, TOP + DAY * 3 + listed + 400 + 130);
    const c = el('canvas', { width: W, height: H }), g = c.getContext('2d');
    const GREEN = '#065049', PAPER = '#fcf6ed';
    const write = (s, x, y, font, { color = GREEN, align = 'left', max = Infinity, cut = false } = {}) => {
      g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic';
      if (cut && g.measureText(s).width > max) {
        const chars = [...s];
        while (chars.length && g.measureText(chars.join('') + '…').width > max) chars.pop();
        s = chars.join('') + '…';
      }
      g.fillText(s, x, y);
    };
    const waves = (y, color) => {
      g.strokeStyle = color; g.lineWidth = 1.3;
      for (const amp of [17, 11, 5, -5, -11, -17]) {
        g.beginPath();
        for (let x = 0; x <= W; x += 6) g.lineTo(x, y + amp * Math.sin(x / W * Math.PI * 18));
        g.stroke();
      }
    };
    g.fillStyle = GREEN; g.fillRect(0, 0, W, H);
    waves(38, '#fcf6ed99');
    write('한꼬집 스튜디오', 64, 118, `700 30px ${SANS}`, { color: PAPER });
    write('딴짓 기입장', 60, 214, `900 88px ${SANS}`, { color: PAPER });
    const bottom = H - 104;
    g.fillStyle = PAPER; g.beginPath();
    g.roundRect ? g.roundRect(32, TOP, W - 64, bottom - TOP, 28) : g.rect(32, TOP, W - 64, bottom - TOP);
    g.fill();
    let y = TOP;
    const rule = (at, w, color) => { g.fillStyle = color; g.fillRect(72, at, W - 144, w); };
    for (const d of days) {
      write(d.name + ' 버린 시간', 80, y + 88, `900 42px ${SANS}`);
      write(d.label, 80 + g.measureText(d.name + ' 버린 시간').width + 28, y + 86, `600 28px ${SANS}`, { color: '#2f6b63' });
      write(num(d.total) + '분', W - 80, y + 92, '64px Hand', { align: 'right' });
      y += DAY;
      for (const r of d.rows) {
        write(readTime(r.t) ? `${r.half} ${readTime(r.t).t}` : '', 80, y + 24, '36px Hand', { color: '#2f6b63' });
        write(r.w.trim(), 250, y + 24, '40px Hand', { max: 530, cut: true });
        write(spentText(readSpent(r).value), W - 80, y + 24, '40px Hand', { align: 'right' });
        y += ROW;
      }
      if (d.rows.length) y += 28;
      rule(y - 2, 3, GREEN);
    }
    g.fillStyle = '#e1e3da'; g.fillRect(32, y + 1, W - 64, DAY - 3);
    write(gain.name, 80, y + 88, `900 46px ${SANS}`);
    write(gain.value, W - 80, y + 94, `900 68px ${SANS}`, { align: 'right' });
    y += DAY;
    rule(y - 2, 3, GREEN);
    /* 남은 자리 한가운데에 도장과 결과 */
    const mid = (y + bottom) / 2, roomy = bottom - y > 520, size = roomy ? 250 : 150;
    g.save(); g.translate(W / 2, mid - (roomy ? 100 : 72));
    if (kind === 'stamp') g.rotate(-7 * Math.PI / 180);
    g.drawImage(cat, -size / 2, -size * cat.height / cat.width / 2, size, size * cat.height / cat.width);
    g.restore();
    let px = roomy ? 116 : 92;
    do { g.font = `900 ${px}px ${SANS}`; } while (g.measureText(text).width > W - 180 && (px -= 4) > 40);
    write(text, W / 2, mid + (roomy ? 160 : 98), g.font, { align: 'center' });
    write(kind === 'now' ? '아직 하루가 끝나지 않은 중간 집계예요' : days[0].total > days[1].total ? '1분만 아껴도 성공!' : '내일은 딱 1분만 덜 해 볼까?', W / 2, mid + (roomy ? 232 : 156), `600 32px ${SANS}`, { align: 'center', color: '#2f6b63' });
    write('삐끗 모아 갓생 살기', 64, H - 40, `800 34px ${SANS}`, { color: PAPER });
    write(SITE.replace(/^https?:\/\/|\/$/g, ''), W - 64, H - 41, `500 23px ${SANS}`, { color: PAPER, align: 'right' });
    const blob = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('빈 그림')), 'image/png'));
    return { file: new File([blob], `딴짓기입장_${days[0].date}.png`, { type: 'image/png' }), src: c.toDataURL('image/png'),
      alt: `딴짓 기입장 결과. 첫날 버린 시간 ${num(days[0].total)}분, 다음 날 버린 시간 ${num(days[1].total)}분, ${gain.name} ${gain.value}. ${text}` };
  }
  async function refreshCard() {
    const turn = ++drawing;
    card = null;
    $('card-save').disabled = true;
    $('card-status').textContent = '';
    try {
      const made = await drawCard($('card-detail').checked);
      if (turn !== drawing) return;
      card = made;
      $('card-img').src = made.src; $('card-img').alt = made.alt; $('card-img').hidden = false;
      $('card-save').disabled = false;
      $('card-status').textContent = touch ? '저장이 안 되면 그림을 길게 눌러 주세요.' : '';
    } catch {
      if (turn !== drawing) return;
      $('card-img').hidden = true;
      $('card-status').textContent = '그림을 만들지 못했어요. 닫았다가 다시 열어 주세요.';
    }
  }
  function openCard() {
    $('card-detail').checked = false;
    $('card-img').hidden = true;
    $('card').showModal();
    refreshCard();
  }
  $('card-detail').addEventListener('change', refreshCard);
  $('card-close').addEventListener('click', () => $('card').close());
  $('card').addEventListener('click', e => { if (e.target === $('card')) $('card').close(); });
  $('card').addEventListener('close', () => { drawing++; card = null; $('card-img').removeAttribute('src'); });
  $('card-save').addEventListener('click', async () => {
    if (!card) return;
    const { file } = card;
    /* 아이폰은 내려받으면 파일 앱으로 가므로, 사진에 저장할 수 있는 공유 창을 연다 */
    if (apple && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    const a = el('a', { href: url, download: file.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });

  /* ── 영수증: 두 날의 합계만 넘긴다. 내역·시각·날짜·방문자 번호는 넘기지 않는다 ── */
  async function openReceipt() {
    const [a, b] = [0, 1].map(i => readDay(view(dateOf(i))));
    if (judge(a, b, today()).kind === 'wait' || a.total > MAX || b.total > MAX) { paint(); return; }
    try { (await import('./assets/receipt/receipt.js')).openReceipt(a.total, b.total); }
    catch { $('fail').textContent = '영수증을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'; }
  }
  $('receipt').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('receipt').close(); });

  /* ── 링크 공유: 주소만 보낸다. 적은 기록은 담기지 않는다 ── */
  let linkTimer = 0;
  async function shareLink() {
    if (touch && navigator.share) {
      try { await navigator.share({ title: '딴짓 기입장', text: '하루에 ‘딱 5분만’이 몇 번이었을까?', url: SITE }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(SITE); }
    catch { prompt('아래 링크를 복사해 주세요', SITE); return; }
    const b = pages[1].link;
    b.textContent = '링크를 복사했어요';
    $('link-status').textContent = '링크를 복사했어요';
    clearTimeout(linkTimer);
    linkTimer = setTimeout(() => { b.textContent = '링크 공유하기'; $('link-status').textContent = ''; }, 2500);
  }

  /* ── 넘기기: 앞장이 90°까지 서고, 이어서 뒷면이 위쪽에 눕는다 ── */
  const ORDER = ['closed', 'guide', 'ledger'];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hingeY = () => $('hinge').getBoundingClientRect().top;
  let busy = false;
  function show(state) { body.dataset.state = state; if (state === 'ledger') paint(); }
  function scrollFor(state) {
    const root = document.documentElement;
    const end = root.scrollHeight - innerHeight, start = hingeY() + scrollY - 8;
    // 안내면이 한 화면에 다 들어올 때만 고정한다. 넘치거나 화면을 확대했으면 스크롤을 남긴다
    root.classList.toggle('locked', state === 'guide' && end <= start && (window.visualViewport?.scale ?? 1) <= 1.01);
    scrollTo({ top: state === 'guide' ? Math.max(0, Math.min(end, start)) : 0, behavior: 'instant' });
  }
  // 화면 크기나 안내면 길이가 바뀌면 고정할지 다시 정한다. 풀릴 때는 보던 자리를 지킨다
  function relock() {
    if (busy || body.dataset.state !== 'guide') return;
    const y = scrollY;
    scrollFor('guide');
    if (!document.documentElement.classList.contains('locked')) scrollTo({ top: y, behavior: 'instant' });
  }
  function settleFocus(state) {
    (state === 'closed' ? $('open') : state === 'guide' ? $('h-guide') : pages[0].h).focus({ preventScroll: true });
  }
  async function go(to) {
    if (to === 'ledger' && !agreed) to = 'guide';
    const from = body.dataset.state;
    if (busy || from === to) return;
    hideToast();
    const y0 = hingeY();
    show(to); scrollFor(to);
    if (calm.matches || !body.animate) { settleFocus(to); return; }
    busy = true;
    const y1 = hingeY(), top = scrollY;
    const back = ORDER.indexOf(to) < ORDER.indexOf(from);
    const low = back ? to : from, high = back ? from : to;
    show(high);
    const front = $(low === 'closed' ? 'cover' : 'guide');
    front.classList.add('leaving');
    body.classList.add('turning');
    $('book').inert = true;
    const y = hingeY(), H = n => n.offsetHeight;
    const lowUpper = $('inside').offsetWidth * 87 / 140;
    const opt = { duration: 1000, fill: 'both', direction: back ? 'reverse' : 'normal' };
    const turn = deg => `perspective(2600px) rotateX(${deg}deg)`;
    const anims = [];
    front.style.transformOrigin = '50% 0';
    anims.push(front.animate([
      { transform: turn(0), filter: 'brightness(1)', easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: turn(90), filter: 'brightness(.8)', offset: .5 }, { transform: turn(90), filter: 'brightness(.8)' }], opt));
    const leaves = low === 'guide' ? [$('p2')] : high === 'ledger' ? [$('inside'), $('p2')] : [$('inside')];
    for (const n of leaves) {
      n.style.transformOrigin = '50% 100%';
      anims.push(n.animate([
        { transform: turn(-90), filter: 'brightness(.8)' },
        { transform: turn(-90), filter: 'brightness(.8)', offset: .5, easing: 'cubic-bezier(.1,.4,.5,1)' },
        { transform: turn(0), filter: 'brightness(1)' }], opt));
    }
    const under = $('under');
    anims.push(under.animate([
      { clipPath: `inset(0 -40px ${Math.max(0, H(under) - H(front) - (low === 'guide' ? 7 : 0))}px -40px round 0 0 18px 18px)` },
      { clipPath: 'inset(0 -40px -10px -40px round 0 0 18px 18px)' }], { ...opt, easing: 'ease-in-out' }));
    if (low === 'guide') anims.push($('inside').animate([
      { clipPath: `inset(${Math.max(0, H($('inside')) - lowUpper)}px 0 0 round 18px 18px 0 0)` },
      { clipPath: 'inset(0 0 0 round 18px 18px 0 0)' }], { ...opt, easing: 'ease-in-out' }));
    anims.push($('book').animate([{ transform: `translateY(${y0 - y}px)` }, { transform: `translateY(${y1 - y}px)` }],
      { duration: 1000, fill: 'both', easing: 'ease-in-out' }));
    await Promise.race([Promise.allSettled(anims.map(a => a.finished)), new Promise(r => setTimeout(r, 1400))]);
    anims.forEach(a => a.cancel());
    front.classList.remove('leaving');
    body.classList.remove('turning');
    $('book').inert = false;
    show(to);
    scrollTo({ top, behavior: 'instant' });
    busy = false;
    relock();
    settleFocus(to);
  }
  const open = () => go(hasAnyRecord() || [...mem.values()].some(d => !isEmptyDay(d)) ? 'ledger' : 'guide');
  $('open').addEventListener('click', open);
  $('cover').addEventListener('click', open);
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  addEventListener('resize', relock);
  window.visualViewport?.addEventListener('resize', relock);
  if (window.ResizeObserver) new ResizeObserver(relock).observe(body);

  setAgree(readAgree());
  if (!agreed && recall(FORGET)) showForget('wait');
  sweep();
  everyDayAt(CLEAN_HOUR, sweep);
  everyDayAt(0, newDay);
  fill();
  if (agreed && hasAnyRecord()) show('ledger');
  flush();
})();
