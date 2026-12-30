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
  const okDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && s >= '2000-01-01' && s <= '9999-12-30' && iso(toDate(s)) === s;

  /* ── 저장: 날짜마다 한 칸 ── */
  const mem = new Map(), dirty = new Set();
  const blankRow = () => ({ t: '', w: '', m: '' });
  const isBlank = r => !(r.t.trim() || r.w.trim() || r.m.trim());
  const isEmptyDay = d => !d.zero && d.rows.every(isBlank);
  function parse(raw) {
    const day = { rows: Array.from({ length: ROWS }, blankRow), zero: false };
    try {
      const o = JSON.parse(raw);
      if (o && Array.isArray(o.rows)) {
        day.rows.forEach((r, i) => { for (const k in r) if (typeof o.rows[i]?.[k] === 'string') r[k] = o.rows[i][k]; });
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
  function save(date) {
    dirty.add(date);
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

  /* 새로고침하면 보던 날짜로, 날이 바뀌면 다시 어제·오늘로 */
  const VIEW = PREFIX + 'view';
  let first = shift(today(), -1);
  try {
    const [seen, date] = (sessionStorage.getItem(VIEW) || '').split('|');
    if (seen === today() && okDate(date)) first = date;
  } catch { /* 보던 날짜만 잊는다 */ }
  const dateOf = i => shift(first, i);

  /* ── 한 줄 읽기 ── */
  function readMinutes(s) {
    s = s.trim();
    if (!s) return { empty: true };
    if (/^[-−–]/.test(s)) return { error: '시간은 음수로 적을 수 없어요. 1분부터 적어 주세요.' };
    if (/^\d*[.,]\d*$/.test(s)) return { error: '쉼표나 소수점 없이 분 단위로 적어 주세요.' };
    if (!/^\d+$/.test(s)) return { error: '숫자만 적어 주세요. 1시간이면 60이에요.' };
    const n = Number(s);
    if (n === 0) return { error: '1분부터 적어 주세요. 딴짓이 없던 날은 줄을 비우면 0분으로 기록할 수 있어요.' };
    if (n > MAX) return { error: '하루는 1,440분이에요. 그 안에서 적어 주세요.' };
    return { value: n };
  }
  function readTime(s) {
    s = s.trim();
    let h, m, x;
    if ((x = /^(\d{1,2})(?::(\d{0,2}))?$/.exec(s))) [h, m] = [x[1], x[2] || 0];
    else if ((x = /^(\d{1,2})(\d\d)$/.exec(s))) [h, m] = [x[1], x[2]];
    else if ((x = /^(\d{1,2})시\s*(?:(\d{1,2})분?|(반))?$/.exec(s))) [h, m] = [x[1], x[3] ? 30 : x[2] || 0];
    else return null;
    return +h < 24 && +m < 60 ? `${pad(+h)}:${pad(+m)}` : null;
  }
  function readDay(day) {
    let total = 0, filled = 0;
    const bad = [];
    day.rows.forEach((r, i) => {
      if (isBlank(r)) return;
      const min = readMinutes(r.m), what = !!r.w.trim();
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
      ui.pick.addEventListener('change', () => { if (okDate(ui.pick.value)) goDate(ui.pick.value); });
      ui.pick.addEventListener('blur', () => { ui.pick.value = first; });
      ui.date.append(ui.pick);
    }
    const tbody = el('tbody');
    for (let r = 0; r < ROWS; r++) {
      const id = `msg-${i}-${r}`;
      const t = el('input', { className: 'time', type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 8, enterKeyHint: 'next' });
      const w = el('textarea', { rows: 1, maxLength: 60, autocomplete: 'off', enterKeyHint: 'next' });
      const m = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 8, enterKeyHint: 'next' });
      const del = el('button', { type: 'button', className: 'del', hidden: true }, '×');
      const msgCell = el('td', { colSpan: 3, id });
      const msg = el('tr', { className: 'msg', hidden: true }, msgCell);
      const tr = el('tr', {}, el('td', {}, t), el('td', {}, w), el('td', {}, el('div', { className: 'min-cell' }, m, '분')), el('td', { className: 'c-del' }, del));
      const row = { t, w, m, del, tr, msg, msgCell, active: false };
      ui.rows.push(row);
      tbody.append(tr, msg);
      for (const k of ['t', 'w', 'm']) {
        row[k].addEventListener('input', () => onInput(i, r, k));
        row[k].addEventListener('keydown', e => {
          if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          (k === 't' ? w : k === 'w' ? m : ui.rows[r + 1]?.t)?.focus();
        });
      }
      t.addEventListener('change', () => {
        const ok = readTime(t.value);
        if (ok && ok !== t.value) { t.value = ok; onInput(i, r, 't'); }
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
      ui.both = el('div', { className: 'both' });
      ui.result = el('div', { className: 'result' });
      const settle = el('div', { className: 'settle' }, ui.both, ui.result);
      ui.result.setAttribute('role', 'status');
      inner.append(settle, wave('flip'));
    }
    $(i ? 'p3' : 'p2').append(inner);
    return ui;
  });

  /* ── 입력·삭제 ── */
  let undo = null, toastTimer = 0;
  function onInput(i, r, k) {
    const date = dateOf(i), day = load(date), field = pages[i].rows[r][k];
    if (k === 'w' && /[\r\n]/.test(field.value)) field.value = field.value.replace(/[\r\n]+/g, ' ');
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
      const day = load(dateOf(i));
      ui.rows.forEach((row, r) => { for (const k of ['t', 'w', 'm']) if (row[k].value !== day.rows[r][k]) row[k].value = day.rows[r][k]; });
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
      const date = dateOf(i), d = toDate(date), day = load(date), sum = readDay(day);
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
          row.w.setAttribute('aria-label', `${at}, 딴짓 내역`);
          row.m.setAttribute('aria-label', `${at}, 쓴 시간, 분`);
          row.del.setAttribute('aria-label', `${at} 지우기`);
        });
      }
      const empty = day.rows.every(isBlank);
      ui.rows.forEach((row, r) => {
        const v = day.rows[r], blank = isBlank(v), min = readMinutes(v.m);
        const needW = !blank && !v.w.trim() && !row.active, needM = !blank && min.empty && !row.active;
        const badT = !!v.t.trim() && !readTime(v.t);
        row.w.classList.toggle('todo', needW);
        row.m.parentNode.classList.toggle('todo', !!(needM || min.error));
        row.t.classList.toggle('todo', badT);
        set(row.w, 'placeholder', needW ? '무슨 딴짓이었나요?' : empty && !day.zero && r === 0 && i === 0 ? '첫 줄 쓰기' : '');
        set(row.m, 'placeholder', needM ? '몇' : '');
        const text = [min.error, badT && '시각은 0730처럼 적어 주세요. 기억나지 않으면 비워도 돼요.'].filter(Boolean).join(' ');
        set(row.msgCell, 'textContent', text);
        set(row.msg, 'hidden', !text);
        for (const [f, wrong, described] of [[row.t, badT, badT], [row.w, needW, false], [row.m, needM || !!min.error, !!min.error]]) {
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
      ui.zero.classList.toggle('off', !empty);
      ui.zero.setAttribute('aria-pressed', String(day.zero));
      set(ui.zero, 'textContent', day.zero ? '✓ 0분으로 기록했어요' : '딴짓 0분으로 기록');
      set(ui.note, 'hidden', sum.total <= MAX);
      return sum;
    });
    if (document.activeElement !== pages[0].pick) set(pages[0].pick, 'value', first);
    set($('to-today'), 'hidden', first === shift(now, -1));
    paintYesterday(now);
    paintResult(read, now, typing);
  }
  /* 날이 바뀌면 화면은 새 어제·오늘로 넘어가므로, 어제 확정된 결산을 한 줄로 알려 준다 */
  function paintYesterday(now) {
    const from = shift(now, -2), [a, b] = [from, shift(now, -1)].map(d => readDay(load(d)));
    const ready = first === shift(now, -1) && a.state === 'done' && b.state === 'done';
    const text = ready ? verdict(a, b) : '';
    set($('yesterday'), 'hidden', !ready);
    if ($('yesterday').dataset.v !== text) {
      $('yesterday').dataset.v = text;
      $('yesterday').replaceChildren('어제 결산', el('b', {}, text), el('u', {}, '펼쳐 보기'));
    }
  }
  $('yesterday').addEventListener('click', () => { goDate(shift(today(), -2)); pages[1].result.scrollIntoView({ block: 'center' }); pages[1].h.focus({ preventScroll: true }); });
  function paintResult([a, b], now, typing) {
    const ui = pages[1], show = s => s.shown ? num(s.total) + '분' : '—';
    const both = show(a) + show(b);
    if (ui.both.dataset.v !== both) {
      ui.both.dataset.v = both;
      ui.both.replaceChildren(el('span', {}, '첫날', el('b', {}, show(a))), el('span', {}, '다음 날', el('b', {}, show(b))));
    }
    const part = [a, b].findIndex(s => s.state === 'partial');
    let text, kind = 'wait', more = '';
    if (part >= 0) {
      const { i, wrong } = [a, b][part].bad[0];
      text = `${NAMES[part]} ${i + 1}번째 줄${wrong ? '의 시간을 다시 봐 주세요' : '을 마저 적으면 비교해 줄게요'}`;
    }
    else if (a.state === 'empty' && b.state === 'empty') text = '이틀을 적으면 여기서 비교해 줄게요';
    else if (a.state === 'empty') text = '첫날 기록을 기다리는 중';
    else if (b.state === 'empty') text = '다음 날 기록을 기다리는 중';
    else if (dateOf(1) >= now && !load(dateOf(1)).zero) {
      /* 아직 끝나지 않은 날은 중간 집계만. 0분은 직접 확정한 것이라 바로 결산한다 */
      const diff = a.total - b.total;
      kind = 'now';
      text = diff > 0 ? `지금까지 ${num(diff)}분 덜 썼어요` : diff < 0 ? `지금까지 ${num(-diff)}분 더 썼어요` : '지금까지 첫날과 같아요';
      more = '이날이 지나면 도장을 찍어 줄게요';
    } else {
      kind = 'stamp';
      text = verdict(a, b);
    }
    /* 숫자를 치는 도중에는 결과를 바꾸지 않고, 손을 멈추거나 줄을 벗어나면 보여 준다 */
    clearTimeout(resultTimer);
    if (text === lastResult) return;
    const write = () => {
      lastResult = text;
      ui.result.className = 'result ' + kind;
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
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
  /* 다른 탭에서 고친 기록을 따라간다 */
  addEventListener('storage', e => {
    if (e.key === null) { mem.forEach((_, d) => { if (!dirty.has(d)) mem.delete(d); }); fill(); return; }
    if (!e.key.startsWith(PREFIX)) return;
    const d = e.key.slice(PREFIX.length);
    if (!dirty.has(d)) { mem.delete(d); fill(); }
  });

  /* ── 넘기기: 앞장이 90°까지 서고, 이어서 뒷면이 위쪽에 눕는다 ── */
  const ORDER = ['closed', 'guide', 'ledger'];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hingeY = () => $('hinge').getBoundingClientRect().top;
  let busy = false;
  function show(state) { body.dataset.state = state; if (state === 'ledger') paint(); }
  function scrollFor(state) {
    const end = document.documentElement.scrollHeight - innerHeight;
    scrollTo({ top: state === 'guide' ? Math.max(0, Math.min(end, hingeY() + scrollY - 8)) : 0, behavior: 'instant' });
  }
  function settleFocus(state) {
    (state === 'closed' ? $('open') : state === 'guide' ? $('h-guide') : pages[0].h).focus({ preventScroll: true });
  }
  async function go(to) {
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
    settleFocus(to);
  }
  const open = () => go(hasAnyRecord() || [...mem.values()].some(d => !isEmptyDay(d)) ? 'ledger' : 'guide');
  $('open').addEventListener('click', open);
  $('cover').addEventListener('click', open);
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  fill();
  if (hasAnyRecord()) show('ledger');
})();
