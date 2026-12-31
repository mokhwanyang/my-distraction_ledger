/* 딴짓 영수증: 기입장의 두 합계를 받아 제인이 영수증을 뽑고, 공유 주소를 복사한다. 누를 때만 불러온다 */
import { EDITION, clock, describe, story } from './story.js';

const $ = id => document.getElementById(id);
const box = $('receipt'), slip = $('slip').getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ── 그리기: 미로와 만든 시안의 그림과 움직임을 그대로 옮겼다 ── */
const surface = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
const art = {};
const glyphBounds=[[41,26,68,92],[209,27,33,91],[346,27,58,91],[495,26,60,92],[640,26,70,93],[795,26,60,91],[943,26,63,92],[1095,27,60,90],[1242,26,66,93],[1394,26,63,92],[1527,15,97,115],[1672,16,107,112],[1823,18,104,108],[1975,16,100,111],[2144,40,62,64]],penPos={"0":[0,0,26],"1":[70,0,26],"2":[140,0,26],"3":[210,0,26],"4":[280,0,26],"5":[350,0,26],"6":[420,0,26],"7":[490,0,26],"8":[560,0,26],"9":[630,0,26],"분":[700,0,43],"추":[770,0,43],"가":[840,0,43],"요":[910,0,43],"봉":[980,0,43],"투":[1050,0,43],"는":[0,80,43],"드":[70,80,43],"릴":[140,80,43],"까":[210,80,43],"남":[280,80,43],"은":[350,80,43],"시":[420,80,43],"간":[490,80,43],"어":[560,80,43],"디":[630,80,43],"에":[700,80,43],"쓰":[770,80,43],"셨":[840,80,43],"죠":[910,80,43],"고":[980,80,43],"객":[1050,80,43],"님":[0,160,43],"한":[70,160,43],"도":[140,160,43],"확":[210,160,43],"인":[280,160,43],"하":[350,160,43],"복":[420,160,43],"사":[490,160,43],"거":[560,160,43],"아":[630,160,43],"닙":[700,160,43],"니":[770,160,43],"다":[840,160,43],"진":[910,160,43],"짜":[980,160,43],"똑":[1050,160,43],"같":[0,240,43],"?":[70,240,25],".":[140,240,12],",":[210,240,12]};
const W=720,H=1280;
const ink='#00473d',cap=x=>Math.min(1,Math.max(0,x)),smooth=x=>(x=cap(x),x*x*(3-2*x)), step=(a,b,x)=>smooth((x-a)/(b-a)),jolt=(t,at,rate,hz)=>t<at?0:Math.exp(-(t-at)*rate)*Math.sin((t-at)*hz*Math.PI*2);
function putAmount(g,value,x,y,em,limit,dotX,heavy){
 const table='0123456789시간분−+';
 const units=[...value].map(key=>{
  let col=table.indexOf(key), unit=key===' '?.245:col>12?.84:col>9?.982:.645;
  return {col,unit}
 });
 const count=units.reduce((a,b)=>a+b.unit,0);
 em=Math.min(em,limit/count);
 const left=x-em*count;
 if(dotX!=null){g.fillStyle=ink;g.beginPath();for(let dx=dotX;dx<left-30;dx+=16.8){g.moveTo(dx+2.3,y);g.arc(dx,y,2.3,0,6.2832)}g.fill()}
 let px=left;
 for(const {col,unit}of units){
  const cx=px+unit*em/2;
  if(col>=13){
    let s=.68*em,f=.155*em;g.fillStyle=ink;g.fillRect(cx-s/2,y-f/2,s,f);
    if(col===14)g.fillRect(cx-f/2,y-s/2,f,s);
  }else if(col!==-1){
    const r=glyphBounds[col], ht=(col>9?.964:.865)*em;
    const wd=col===1?.388*em:col>=10?.916*em:em*.576;
    const gap=heavy?.013*em:0;
    g.drawImage(art.glyphs,...r,cx-wd/2-gap,y-ht/2,wd+gap,ht);
    if(heavy)g.drawImage(art.glyphs,...r,cx-wd/2+gap,y-ht/2,wd,ht);
  }
  px+=unit*em;
 }
 return em*count
}
function hand(g,text,x,y,max){
 let len=[...text].reduce((n,k)=>n+(k===' '?18:penPos[k][2]),0),scale=Math.min(1.17,max/len);
 g.save();g.translate(x,y);g.scale(scale,1.13);
 let px=0;
 for(const [n,k]of [...text].entries()){
  if(k===' '){px+=18;continue}
  const [u,v,advance]=penPos[k];g.save();g.translate(px+18,27+Math.sin(n*13.8+v)*2.4);
  g.rotate(.046*Math.sin(n*2+u));g.drawImage(art.pen,u,v,70,77,-34,-37,70,77);g.restore();px+=advance;
 }
 g.restore()
}
const light= (g,y,height,a,b)=>{let v=g.createLinearGradient(0,y,0,y+height);v.addColorStop(0,a);v.addColorStop(1,b);g.fillStyle=v;return v};
const sheet=surface(935,1468), topping=surface(935,1468), table=surface(W,H);
let stampWidth=200;
function texture(){
 const g=table.getContext('2d'),im=g.createImageData(W,H);let r=450572;
 for(let y=0,z=0;y<H;y++)for(let x=0;x<W;x++){
  r=r*16807%2147483647;
  let m=5.6*(r/2147483647-.5)-7*((y/H-.34)**2+(x/W-.48)**2)+Math.sin(x*.07+y*.08)*.35;
  im.data[z++]=246+m;im.data[z++]=237+m;im.data[z++]=223+m;im.data[z++]=255;
 }
 g.putImageData(im,0,0)
}
function prepare(scene){
 let g=sheet.getContext('2d');
 g.clearRect(0,0,935,1468);g.drawImage(art.atlas,0,200,935,1308,0,159,935,1308);
 putAmount(g,clock(scene.a),824,469,47,360,254,false);
 putAmount(g,clock(scene.b),824,537,47,360,254,false);
 let strip=surface(500,115),k=strip.getContext('2d');
 stampWidth=putAmount(k,scene.delta,488,57,85,442,null,true);
 g.fillStyle=ink;for(let x=299;x<816-stampWidth-31;x+=17){g.beginPath();g.arc(x,681,2.33,0,6.2832);g.fill()}
 g=topping.getContext('2d');g.clearRect(0,0,935,1468);g.drawImage(strip,333,623);
 if(scene.diff===-1)g.drawImage(art.original,441,1020);
 else {hand(g,scene.lines[0],445,1028,386);hand(g,scene.lines[1],445,1104,382)}
}
function feed(t,s,e){
 const x=cap((t-s)/(e-s)),r=.14;
 return x<r?x*x/(2*r*(1-r)):x>1-r?1-(1-x)*(1-x)/(2*r*(1-r)):(x-r*.5)/(1-r)
}
const lengthAt=t=>156+451*feed(t,.095,.636)+381*feed(t,.727,1.143)+318*feed(t,1.233,1.637);
function frame(g,t) {
 const follow=step(-.035,1.98,t),pull=step(3.10,3.91,t);
 const hit=.87*jolt(t,1.655,13,7)+1.25*jolt(t,1.993,21,8);
 const tremble=jolt(t,.079,22,11)+jolt(t,.71,26,11)+jolt(t,1.225,23,12)+jolt(t,1.64,23,10);
 const scale=(1.54-.412*follow-.075*pull+.0035*hit)*W/1080;
 const sy=H/2-scale*(251+565*follow+43*pull+hit*2.1);
 const L=lengthAt(t),v=(lengthAt(t+.002)-lengthAt(t-.002))*.25;
 const bob=jolt(t,.6,7,4)*.9+jolt(t,1.124,6.5,3.77)*.79+jolt(t,1.619,5.3,3.9)*.69;
 const tip=L+159+(bob*1.3)+(v*.65*Math.sin(186*t)),sh=tip-1465;
 const shift=v*.6*Math.sin(302*t)+hit*.6;
 g.drawImage(table,0,0);
 g.save();g.translate(W*.5+shift*scale,sy);g.scale(scale,scale);g.translate(-467.5,0);
 g.save();g.shadowColor='rgba(41,24,10,.43)';g.shadowOffsetY=11*scale;g.shadowBlur=20*scale;
 g.drawImage(art.atlas,0,0,935,196,0,tremble,935,196);g.restore();
 g.save();g.beginPath();g.moveTo(86,159);g.lineTo(849,159);g.lineTo(854,195);g.lineTo(935,196);g.lineTo(935,1700);g.lineTo(0,1700);g.lineTo(0,196);g.lineTo(81,195);g.closePath();g.clip();
 g.save();
 const shear=(bob*2.4+v*1.4*Math.sin(12*t))/L;
 g.transform(1,0,shear,1,-159*shear,0);
 g.translate(0,sh);
 const bend=7*cap(v*.9)+8*bob;
 g.save();g.shadowColor='rgba(58,32,5,.45)';g.shadowBlur=(21+bend*.4)*scale;g.shadowOffsetY=(15+bend)*scale;
 g.drawImage(sheet,0,0);g.restore();
 if(t>=1.91){
    const size=1+.31*(1-step(1.905,1.993,t))-.047*jolt(t,1.993,18,7.8),cx=821-stampWidth/2;
    g.save();g.globalAlpha=step(1.92,1.993,t);g.translate(cx,680);g.scale(size,size);g.translate(-cx,-680);g.drawImage(topping,300,620,550,120,300,620,550,120);g.restore()
 }
 const blink=step(2.22,2.31,t)*(1-step(2.38,2.47,t));
 if(blink>0)for(const x of [203,271]){
   let h=blink*12;g.drawImage(sheet,x-11,1064,22,h*.64,x-11,1089-h,22,h+.5)
 }
 for(let i=0;i<3;i++){
   const a=step(2.355+.055*i,2.427+.055*i,t);if(!a)continue;
   g.save();g.globalAlpha=a;const l=[0,19,32,58];g.drawImage(art.rays,l[i],0,l[i+1]-l[i],53,344+l[i],1023,l[i+1]-l[i],53);g.restore()
 }
 for(let i=0;i<2;i++){
   const w=439*(i?step(2.91,3.35,t):step(2.465,2.95,t)),y=i?1100:1005;
   if(w>0)g.drawImage(topping,422,y,w,i?114:95,422,y,w,i?114:95)
 }
 g.restore();
 const grd=g.createLinearGradient(0,159,0,231);grd.addColorStop(0,'rgba(19,13,4,.58)');grd.addColorStop(.35,'rgba(33,20,3,.06)');grd.addColorStop(1,'rgba(55,30,1,0)');
 g.fillStyle=grd;g.fillRect(68,159,800,72);g.restore();
 g.restore()
}

/* ── 그림 불러오기: 실패하면 다음에 누를 때 다시 받는다 ── */
let ready = null;
const picture = src => new Promise((ok, no) => { const n = new Image(); n.onload = () => ok(n); n.onerror = no; n.src = src; });
const loadArt = () => ready ||= Promise.all(['atlas.webp', 'glyphs.png', 'original.png', 'pen.png', 'rays.png'].map(async f => {
  art[f.split('.')[0]] = await picture(new URL(f, import.meta.url).href);
})).then(texture).catch(e => { ready = null; throw e; });

/* ── 순서: load 준비 → print 출력 → done 공유 그림. 닫거나 다시 뽑으면 turn이 바뀌어 앞의 일은 멈춘다 ── */
let turn = 0, now = null, raf = 0;
const phase = name => { box.dataset.phase = name; box.scrollTop = 0; };
const say = text => { $('receipt-say').textContent = text; };
const path = s => `${EDITION}/${s.a}-${s.b}`;

export async function openReceipt(a, b) {
  const mine = ++turn, s = now = story(a, b);
  cancelAnimationFrame(raf);
  say(''); $('receipt-link').hidden = true;
  $('receipt-load').textContent = '제인이 영수증을 준비하고 있어요.';
  phase('load');
  if (!box.open) box.showModal();
  loadCard(s, mine);
  try { await loadArt(); }
  catch { if (mine === turn) $('receipt-load').textContent = '영수증을 열지 못했어요. 닫았다가 다시 뽑아 주세요.'; return; }
  if (mine !== turn) return;
  prepare(s);
  if (calm.matches) { finish(); return; }
  phase('print');
  $('receipt-skip').focus({ preventScroll: true });
  let last = 0, elapsed = 0, drawn = -1;
  const tick = time => {
    if (mine !== turn) return;
    if (document.hidden) last = 0;
    else {
      if (last) elapsed += Math.min(100, Math.max(0, time - last));
      last = time;
      if (elapsed >= 5000) { finish(); return; }
      const n = Math.floor(elapsed * .024);
      if (n !== drawn) { drawn = n; draw(elapsed / 1000); }
    }
    raf = requestAnimationFrame(tick);
  };
  draw(0);
  raf = requestAnimationFrame(tick);
}
function draw(t) { slip.save(); slip.translate(0, -22); frame(slip, t); slip.restore(); }

function finish() {
  cancelAnimationFrame(raf);
  phase('done');
  $('receipt-title').focus({ preventScroll: true });
}

/* SNS가 가져갈 그림을 그대로 보여 준다. 이 그림이 열려야 링크를 복사할 수 있다 */
async function loadCard(s, mine) {
  const img = $('receipt-card'), note = $('receipt-note'), copy = $('receipt-copy'), again = $('receipt-again');
  img.hidden = copy.hidden = again.hidden = true;
  note.textContent = '공유할 그림을 만들고 있어요.';
  try {
    const { src } = await picture(`/card/${path(s)}.png`);
    if (mine !== turn) return;
    img.src = src; img.alt = describe(s) + ' 나도 영수증 발급받기';
    img.hidden = copy.hidden = false;
    note.textContent = '링크를 가진 사람은 어제와 오늘의 딴짓 시간과 차액을 볼 수 있어요.';
  } catch {
    if (mine !== turn) return;
    again.hidden = false;
    note.textContent = '공유할 그림을 만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.';
  }
}

async function copyLink() {
  const mine = turn, link = `${location.origin}/r/${path(now)}`, field = $('receipt-link');
  let ok = false;
  try { await navigator.clipboard.writeText(link); ok = true; } catch { /* 아래 방법으로 다시 해 본다 */ }
  if (mine !== turn) return;
  if (!ok) {
    field.value = link; field.hidden = false; field.focus(); field.setSelectionRange(0, link.length);
    try { ok = document.execCommand('copy'); } catch { /* 직접 복사하게 둔다 */ }
  }
  field.hidden = ok;
  if (ok) $('receipt-copy').focus({ preventScroll: true });
  say(ok ? '복사했어요. X 게시물 작성창에 붙여넣어 보세요.' : '자동 복사가 차단됐어요. 선택된 주소를 복사해 주세요.');
}

$('receipt-skip').addEventListener('click', finish);
$('receipt-copy').addEventListener('click', copyLink);
$('receipt-again').addEventListener('click', () => loadCard(now, turn));
$('receipt-link').addEventListener('click', e => e.target.select());
box.addEventListener('close', () => { turn++; cancelAnimationFrame(raf); });
