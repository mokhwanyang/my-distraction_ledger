/**
 * 딴짓 기입장: 저장에 동의한 방문자의 기록을 이 시트에 받는다.
 * @OnlyCurrentDoc
 *
 * 처음 한 번 setup을 실행한 다음, 웹 앱으로 배포한다.
 * (실행 사용자: 나 / 액세스 권한이 있는 사용자: 모든 사용자)
 */
const TAB = '기록';
const COLS = 7;          // 저장한 때, 방문자 번호, 기록 날짜, 줄, 몇 시쯤, 딴짓 내역, 쓴 시간(분)
const KEEP_DAYS = 365;   // 동의 안내에 적은 보관 기간. 바꾸면 안내 문구도 함께 바꾼다
const MAX_TOTAL = 50000; // 장난으로 시트가 가득 차는 것을 막는다

/** 하루에 한 번 오래된 기록을 지우도록 예약한다. */
function setup() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'removeOld')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('removeOld').timeBased().everyDays(1).atHour(4).create();
}

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(q.id)) throw new Error('방문자 번호');
    if (q.forget === true) locked(() => removeRows(findRows(r => r[1] === q.id)));
    else {
      if (!/^\d{4}-\d\d-\d\d$/.test(q.date)) throw new Error('날짜');
      const rows = readRows(q);
      locked(() => replaceDay(q.id, q.date, rows));
    }
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err.message || err) });
  }
}

function doGet() { return reply({ ok: true, name: '딴짓 기입장' }); }

function removeOld() {
  const limit = Date.now() - KEEP_DAYS * 86400000;
  locked(() => removeRows(findRows(r => r[0] instanceof Date && r[0].getTime() < limit)));
}

function readRows(q) {
  if (!Array.isArray(q.rows) || q.rows.length > 8) throw new Error('줄 수');
  if (q.rows.reduce((sum, r) => sum + Number(r.min), 0) > 1440) throw new Error('하루 합계');
  const now = new Date();
  return q.rows.map(r => {
    const n = Number(r.n), min = Number(r.min), what = String(r.what || '').trim();
    if (!Number.isInteger(n) || n < 0 || n > 8) throw new Error('줄 번호');
    if (!Number.isInteger(min) || min < 0 || min > 1440) throw new Error('쓴 시간');
    if (!what || what.length > 60) throw new Error('딴짓 내역');
    const at = /^(오전|오후) \d{1,2}:\d\d$/.test(r.at) ? r.at : '';
    return [now, text(q.id), text(q.date), n, text(at), text(what), min];
  });
}

/** 앞에 '를 붙여, =로 시작하는 글이 수식으로 실행되지 않게 한다. */
function text(s) { return s ? "'" + s : ''; }

/** 같은 방문자의 같은 날짜는 새 기록으로 바꾼다. 새 줄을 먼저 적고 옛 줄을 지운다. */
function replaceDay(id, date, rows) {
  const old = findRows(r => r[1] === id && String(r[2]) === date);
  if (rows.length) {
    const s = tab(), last = s.getLastRow();
    if (last - old.length + rows.length > MAX_TOTAL) throw new Error('시트가 가득 찼어요');
    const short = last + rows.length - s.getMaxRows();
    if (short > 0) s.insertRowsAfter(s.getMaxRows(), short + 100);
    s.getRange(last + 1, 1, rows.length, COLS).setValues(rows);
  }
  removeRows(old);
}

function findRows(match) {
  const s = tab(), last = s.getLastRow();
  if (last < 2) return [];
  return s.getRange(2, 1, last - 1, COLS).getValues()
    .map((r, i) => (match(r) ? i + 2 : 0)).filter(Boolean);
}

function removeRows(list) {
  if (!list.length) return;
  const s = tab();
  // 제목 줄만 남기고 모두 지우는 것은 시트가 막으므로 빈 줄을 하나 남겨 둔다
  if (s.getMaxRows() - list.length < 2) s.insertRowsAfter(s.getMaxRows(), 100);
  for (let i = list.length - 1; i >= 0;) {
    let j = i;
    while (j > 0 && list[j - 1] === list[j] - 1) j--;
    s.deleteRows(list[j], i - j + 1);
    i = j - 1;
  }
}

function tab() {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB);
  if (!s) throw new Error('기록 탭이 없어요');
  return s;
}

function locked(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { work(); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
