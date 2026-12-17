'use strict';

const copy = {
  zh: {
    controls:'网站操作', sections:'简历栏目', work:'工作经历', education:'教育经历', projects:'项目经历', portfolio:'个人作品',
    interests:'爱好', singing:'唱歌', hiking:'徒步', travel:'旅行', tools:'探索新工具',
    reduced:'减少动态', share:'分享', replay:'重播开场', skip:'跳过开场', close:'关闭',
    empty:'待补充', github:'GitHub 仓库', websites:'网站', files:'文件作品集', copied:'链接已复制',
    siteLink:'网站链接', copyManually:'选中链接即可复制。', localLink:'当前是本地预览地址，部署后可分享给其他人。'
  },
  en: {
    controls:'Site controls', sections:'Résumé sections', work:'Work Experience', education:'Education', projects:'Projects', portfolio:'Portfolio',
    interests:'Interests', singing:'Singing', hiking:'Hiking', travel:'Travel', tools:'Exploring new tools',
    reduced:'Reduce motion', share:'Share', replay:'Replay intro', skip:'Skip intro', close:'Close',
    empty:'To be added', github:'GitHub repositories', websites:'Websites', files:'Portfolio files', copied:'Link copied',
    siteLink:'Website link', copyManually:'Select the link to copy it.', localLink:'This is a local preview. Deploy the site to share it with others.'
  }
};

const element = (selector) => document.querySelector(selector);
const details = element('#details');
const shareDialog = element('#share-dialog');
const title = element('#dialog-title');
const body = element('#dialog-body');
const pose = element('#pose');
const figureVideo = element('#video-window');
const video = element('#video');
const play = element('#play');
const motion = element('#motion');
const language = element('#language');
const status = element('#status');
const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canHover = matchMedia('(hover: hover) and (pointer: fine)');
const tickets = [...document.querySelectorAll('.ticket')];
const clipCanvas = element('#intro-canvas');
const clipContext = clipCanvas.getContext('2d', { willReadFrequently: true });
const size = clipCanvas.width;
const visited = new Uint8Array(size * size);
const queue = new Uint32Array(visited.length);
let pendingFrame;

function drawPortrait() {
  clipContext.drawImage(video, 0, 0, size, size);
  const image = clipContext.getImageData(0, 0, size, size);
  const data = image.data;
  visited.fill(0);
  let cursor = 0;
  let tail = 0;
  function enqueue(index) {
    if (visited[index]) return;
    visited[index] = 1;
    const byte = index * 4;
    const r = data[byte], g = data[byte + 1], b = data[byte + 2];
    const minimum = Math.min(r, g, b);
    if (minimum < 231 || Math.max(r, g, b) - minimum > 18) return;
    queue[tail++] = index;
    data[byte + 3] = 0;
  }
  for (let x = 0; x < size; x++) enqueue(x);
  for (let y = 1; y < size; y++) {
    enqueue(y * size);
    enqueue((y + 1) * size - 1);
  }
  // A raised hand can close off a pocket of background beside the hair.
  for (let y = Math.floor(size * .36); y < size * .52; y++)
    for (let x = Math.floor(size * .17); x < size * .35; x++)
      enqueue(y * size + x);
  while (cursor < tail) {
    const index = queue[cursor++];
    if (index % size > 0) enqueue(index - 1);
    if (index % size < size - 1) enqueue(index + 1);
    if (index >= size) enqueue(index - size);
    if (index < visited.length - size) enqueue(index + size);
  }
  clipContext.putImageData(image, 0, 0);
}

function startPortrait(token) {
  const update = () => {
    if (token !== introToken || !introActive || video.paused || video.ended) return;
    try {
      drawPortrait();
      figureVideo.classList.add('keyed');
    } catch {
      figureVideo.classList.remove('keyed');
    }
    figureVideo.hidden = false;
    figureVideo.parentElement.classList.add('playing');
    pendingFrame = typeof video.requestVideoFrameCallback === 'function'
      ? video.requestVideoFrameCallback(update)
      : requestAnimationFrame(update);
  };
  update();
}

function stopPortrait() {
  if (pendingFrame !== undefined) {
    if (typeof video.cancelVideoFrameCallback === 'function') video.cancelVideoFrameCallback(pendingFrame);
    else cancelAnimationFrame(pendingFrame);
  }
  pendingFrame = undefined;
  figureVideo.parentElement.classList.remove('playing');
}

const poses = tickets.map((ticket, index) => {
  const image = new Image();
  image.src = `./pose-${index + 1}.webp`;
  return image;
});
let lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'zh';
let activeSection;
let pointerTicket;
let focusTicket;
let introActive = false;
let introToken = 0;
let introTimer;
let messageTimer;
let motionMode;
try { motionMode = localStorage.getItem('sia-reduced-motion'); } catch {}
const reduced = () => mediaMotion.matches || motionMode === 'true';
const t = (key) => copy[lang][key];
const localized = (value) => value?.[lang] || '';

function renderLanguage() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-copy]').forEach((node) => { node.textContent = t(node.dataset.copy); });
  document.querySelectorAll('[data-label]').forEach((node) => { node.setAttribute('aria-label', t(node.dataset.label)); });
  language.textContent = lang === 'zh' ? 'EN' : '中文';
  language.setAttribute('aria-label', lang === 'zh' ? 'Switch to English' : '切换为中文');
  play.textContent = t(introActive ? 'skip' : 'replay');
  if (details.open && activeSection) renderDetails(activeSection);
}

function add(parent, type, text, className) {
  const node = document.createElement(type);
  if (className) node.className = className;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

function renderDetails(section) {
  title.textContent = t(section);
  body.replaceChildren();
  if (section === 'portfolio') {
    Object.entries(window.resumeContent.portfolio).forEach(([category, items]) => {
      const group = add(body, 'section', '', 'entry');
      add(group, 'h3', t(category));
      if (!items.length) add(group, 'p', t('empty'));
      else {
        const list = add(group, 'ul');
        items.forEach((item) => {
          let url;
          try { url = new URL(item.url, document.baseURI); } catch { return; }
          if (!['https:', 'http:', 'file:'].includes(url.protocol)) return;
          const entry = add(list, 'li');
          const link = add(entry, 'a', localized(item.title));
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          if (category === 'files' && url.origin === location.origin) {
            entry.append(' · ');
            const label = lang === 'zh' ? '下载 PDF' : 'Download PDF';
            const download = add(entry, 'a', label);
            download.href = url.href;
            download.download = localized(item.title) + '.pdf';
            download.setAttribute('aria-label', label + ' — ' + localized(item.title));
          }
        });
      }
    });
    return;
  }
  const entries = window.resumeContent[section];
  if (!entries.length) add(body, 'p', t('empty'), 'entry');
  entries.forEach((item) => {
    const entry = add(body, 'section', '', 'entry');
    add(entry, 'h3', localized(item.title));
    if (item.role) add(entry, 'p', localized(item.role));
    if (item.dates) add(entry, 'p', localized(item.dates), 'dates');
    if (item.bullets?.length) {
      const list = add(entry, 'ul');
      item.bullets.forEach((bullet) => add(list, 'li', localized(bullet)));
    }
  });
}

function renderPose() {
  const ticket = details.open || introActive ? null : (pointerTicket || focusTicket);
  tickets.forEach((button) => button.classList.toggle('is-active', button === ticket));
  const image = ticket ? poses[tickets.indexOf(ticket)] : null;
  const source = image?.naturalWidth ? image.getAttribute('src') : './pose-0.webp';
  if (pose.getAttribute('src') !== source) pose.src = source;
}

function stopIntro() {
  introToken++;
  clearTimeout(introTimer);
  introActive = false;
  video.pause();
  stopPortrait();
  figureVideo.hidden = true;
  play.textContent = t('replay');
  renderPose();
}

async function startIntro(manual = false) {
  if (reduced() && !manual) return;
  if (introActive) return;
  const token = ++introToken;
  introActive = true;
  play.textContent = t('skip');
  renderPose();
  if (!video.hasAttribute('src')) video.src = './intro.mp4';
  video.muted = true;
  video.currentTime = 0;
  introTimer = setTimeout(() => { if (token === introToken) stopIntro(); }, 8500);
  try {
    await video.play();
    if (token === introToken) startPortrait(token);
    else if (!introActive) video.pause();
  } catch {
    if (token === introToken) stopIntro();
  }
}

function updateMotion() {
  document.documentElement.dataset.motion = reduced() ? 'reduce' : 'auto';
  motion.setAttribute('aria-pressed', String(reduced()));
  motion.disabled = mediaMotion.matches;
  if (reduced() && introActive) stopIntro();
}

function notify(message) {
  clearTimeout(messageTimer);
  status.hidden = false;
  status.textContent = message;
  messageTimer = setTimeout(() => { status.hidden = true; }, 3500);
}

async function shareSite() {
  const url = new URL(location.href);
  url.hash = '';
  const isLocal = url.protocol === 'file:' || ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if (!isLocal && navigator.share) {
    try { await navigator.share({ title: document.title, url: url.href }); return; }
    catch (error) { if (error.name === 'AbortError') return; }
  }
  if (!isLocal && navigator.clipboard) {
    try { await navigator.clipboard.writeText(url.href); notify(t('copied')); return; }
    catch {}
  }
  const field = element('#share-url');
  field.value = url.href;
  element('#share-note').textContent = t(isLocal ? 'localLink' : 'copyManually');
  shareDialog.showModal();
  field.select();
}

tickets.forEach((ticket) => {
  ticket.addEventListener('pointerenter', (event) => {
    if (canHover.matches && event.pointerType !== 'touch') {
      if (introActive) stopIntro();
      focusTicket = null;
      pointerTicket = ticket;
      renderPose();
    }
  });
  ticket.addEventListener('pointerleave', () => {
    if (pointerTicket === ticket) pointerTicket = null;
    renderPose();
  });
  ticket.addEventListener('focus', () => {
    if (ticket.matches(':focus-visible')) focusTicket = ticket;
    renderPose();
  });
  ticket.addEventListener('blur', () => {
    if (focusTicket === ticket) focusTicket = null;
    renderPose();
  });
  ticket.addEventListener('click', () => {
    stopIntro();
    activeSection = ticket.dataset.section;
    renderDetails(activeSection);
    details.showModal();
    details.scrollTop = 0;
    renderPose();
  });
});
poses.forEach((image) => image.addEventListener('load', renderPose));
details.addEventListener('close', () => {
  activeSection = undefined;
  pointerTicket = null;
  renderPose();
});
[details, shareDialog].forEach((dialog) => {
  dialog.addEventListener('click', (event) => { if (event.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  } });
});
element('#close').addEventListener('click', () => details.close());
element('#close-share').addEventListener('click', () => shareDialog.close());
element('#share').addEventListener('click', shareSite);
language.addEventListener('click', () => {
  lang = lang === 'zh' ? 'en' : 'zh';
  const url = new URL(location.href);
  if (lang === 'en') url.searchParams.set('lang', 'en');
  else url.searchParams.delete('lang');
  try { history.replaceState(null, '', url); } catch {}
  renderLanguage();
});
motion.addEventListener('click', () => {
  motionMode = String(!reduced());
  try { localStorage.setItem('sia-reduced-motion', motionMode); } catch {}
  updateMotion();
});
mediaMotion.addEventListener('change', updateMotion);
play.addEventListener('click', () => introActive ? stopIntro() : startIntro(true));
video.addEventListener('ended', stopIntro);
video.addEventListener('error', stopIntro);
updateMotion();
renderLanguage();
startIntro();

function home(){
 const en=lang==='en';
 document.querySelectorAll('[data-en]').forEach(n=>{n.dataset.zh??=n.innerHTML;n.innerHTML=en?n.dataset.en:n.dataset.zh});
 const metrics=element('#metrics'),list=element('#list'),reports=element('#reports');
 [metrics,list,reports].forEach(n=>n.replaceChildren());
 window.stats.forEach(item=>{
 const row=add(metrics,'div','');
 add(row,'strong',item[en?2:0]);add(row,'span',item[en?3:1]);
 });
 window.journey.forEach(([date,zh,desc,english,summary,skills,skillsEn])=>{
 const card=add(list,'div','','chapter');
 add(card,'small',en?date.replace('至今','Present'):date);
 add(card,'h3',en?english:zh);
 add(card,'div',en?summary:desc);
 if(skills){
 add(card,'p',en?skillsEn:skills);
 for(let k=0;k<6;k++){
 const f=add(card,'i','✿'); f.setAttribute('aria-hidden','true');
 f.style.cssText='right:'+ [3,14,26,5,36,46][k]+'%;top:'+ [5,32,8,68,49,13][k]+'%;font-size:'+ [75,45,32,26,20,16][k]+'px;animation-delay:-'+k*1.3+'s';
 }
 }
 });
 window.resumeContent.portfolio.files.forEach((f,i)=>{
 const card=add(reports,'article','');
 add(card,'small','PDF   /   0'+(i+1));
 const a=add(card,'a',localized(f.title)+' ↗');a.href=f.url;a.target='_blank';a.rel='noopener';
 const down=add(card,'a',en?'Download PDF ↓':'下载 PDF ↓');down.href=f.url;down.download=f.title.zh+'.pdf';
 });
}
home();language.addEventListener('click',home);
const photo=element('#photo');
document.querySelectorAll('.frame').forEach(frame=>frame.onclick=()=>{
 photo.querySelector('img').alt='HIIFF';photo.querySelector('img').src=frame.firstElementChild.src;
 photo.showModal();
});
photo.onclick=e=>{if(e.target===photo)photo.close()};

(()=>{
const album=element('#album'), L=(zh,en)=>lang==='zh'?zh:en;
const walks=[
 ['2026-06','昂蒂布','Antibes','4772 sea 8481 8507'],
 ['2026-08','高黎贡山','Gaoligong Mountains','5108 5120 5134 5157'],
 ['2026-08','虎跳峡','Tiger Leaping Gorge','5472 5479 5631 6196'],
 ['2026-09','阿布吉措','Abuji Lake','6383 6464 6502 6550'],
 ['2026-10','苍山','Cangshan','8159 8157 8156 8140']
];
function storage(action){
 return new Promise((resolve,reject)=>{
 const open=indexedDB.open('sia-global-albums',1);
 open.onupgradeneeded=()=>open.result.createObjectStore('photos',{keyPath:'id'});
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{
 const db=open.result,tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos');
 action?.(store);
 const all=store.getAll();
 tx.oncomplete=()=>resolve(all.result);
 tx.onabort=()=>reject(tx.error);db.close();
 };
 });
}
async function resize(file){
 const img=await createImageBitmap(file),canvas=document.createElement('canvas');
 const scale=Math.min(1,1800/Math.max(img.width,img.height));
 canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
 return canvas.toDataURL('image/jpeg',.87);
}
function show(key){
 if(key==='travel'||key==='hiking')return travel(key);
 album.replaceChildren();
 const head=add(album,'div','','dialog-head');
 add(head,'h2',t(key));add(head,'button',t('close')+' ×').onclick=()=>album.close();
 const area=add(album,'main');
 album.showModal();album.scrollTop=0;
 if(key==='singing'){add(area,'p',L('♫  唱歌的照片，待补充','♫  Singing photos coming soon'));return}
}
document.querySelectorAll('[data-wall]').forEach(b=>b.onclick=()=>show(b.dataset.wall));
// Travel wall start
function travel(key){
 album.replaceChildren();album.classList.add("travel-open");const root=add(album,"div").attachShadow({mode:"open"});
 let html="<style>\n*{box-sizing:border-box}:host{display:block;margin:0;background:#faf8f1;color:#211d2b;font:15px Arial,\"PingFang SC\",sans-serif}button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}header,footer,nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header,footer{justify-content:space-between;margin:0 5vw;padding:18px 0;border-bottom:1px solid #dcd8d0}b{font-size:20px;letter-spacing:-1px}b span,em{color:#5634c9}small{font:12px monospace;letter-spacing:1px}h1{text-align:center;font-size:clamp(28px,4vw,54px);margin:2.6vh 0 2vh;letter-spacing:-.04em}em{font:italic 1.09em Georgia}nav{justify-content:center;padding:0 12px}nav button,footer button,header button,dialog button{border:1px solid;border-radius:30px;padding:8px 17px}nav button[aria-pressed=true]{background:#29233a;color:white}nav button:hover,footer button:hover,header button{background:#e8deff;color:#382574}#wall{position:relative;height:clamp(400px,64vh,850px);overflow:hidden;touch-action:pan-y;perspective:1100px;cursor:grab;background:radial-gradient(ellipse,#e7e1f6,transparent 69%)}.tile{position:absolute;left:50%;top:50%;padding:0;will-change:transform}.print{display:block;background:white;padding:8px 8px 0;height:100%;border-radius:5px;box-shadow:0 9px 18px #24163422,0 1px 3px #24163422;transition:.25s;pointer-events:none}.tile img{display:block;width:100%;height:calc(100% - 32px);object-fit:cover}.label{display:flex;align-items:center;justify-content:space-between;height:32px;font-size:13px;font-weight:bold}.label small{font-size:10px;letter-spacing:0;color:#625975}\n@media(hover:hover){.tile:hover .print{transform:scale(1.085);box-shadow:0 14px 30px #25174844}.tile:hover{z-index:99!important}}\nfooter{border:0;border-top:1px solid #dcd8d0;color:#5f576d;font-size:13px}footer button{font-size:20px;padding:6px 15px}dialog{background:#faf8f1;border:none;border-radius:12px;padding:12px}dialog::backdrop{background:#171122db}dialog img{display:block;max-width:85vw;max-height:76svh}dialog div{display:flex;align-items:center;justify-content:space-between;margin-top:10px}input{display:block;margin:12px 0;padding:10px;max-width:100%;font:inherit}form button:last-child{background:#ffe97e}\n@media(max-width:650px){nav{gap:6px}nav button{padding:6px 11px;font-size:13px}header small,footer small{display:none}#wall{height:57svh}.print{padding:5px 5px 0}.label{font-size:12px}footer{font-size:12px}footer button{padding:4px 10px}}\n[hidden]{display:none!important}.actions{display:flex;gap:6px;flex-wrap:wrap}.actions button{padding:7px 10px;font-size:14px}#status{text-align:center;color:#5736a8;padding:6px;font-size:14px}#wall{height:clamp(340px,57svh,850px)}#wall:empty:before{content:attr(data-empty);position:absolute;top:45%;width:100%;text-align:center;font-size:20px;color:#5634a9}#viewer button{padding:7px}#viewer div{flex-wrap:wrap;gap:10px}button{touch-action:manipulation}.label span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}header{padding:12px 0}input{min-width:0}#editor{max-width:92vw}header b{font-size:18px}@media(max-width:600px){header small,header b{display:none}.actions{width:100%;justify-content:space-between}header{margin:0 3%}.actions button{font-size:12px;padding:7px}.label small{font-size:9px}}nav{gap:6px;margin:6px auto;max-width:96%;max-height:88px;overflow:auto}nav button{font-size:14px;padding:6px 14px}#years button{border-color:transparent;color:#513799;background:#eee8fb}#years button[aria-pressed=true]{background:#583ab3;color:white}#motto{text-align:center;color:#4927ab;font-size:clamp(22px,2.5vw,36px);font-weight:bold;text-wrap:balance;margin:20px auto 32px;width:92%}#wall{height:clamp(340px,52svh,850px)}#status{font-size:12px}label{display:block;font-weight:bold}input{width:100%;font-weight:400}#editor p{font-size:14px}#editor{width:420px}#count{display:inline}footer{gap:4px}@media(max-width:650px){nav button{padding:5px 10px;font-size:13px}footer span{display:none}}.time{margin-top:20px;font-weight:bold}.time div{display:flex;gap:12px;margin:10px 0 16px}.time select{flex:1;min-width:0;padding:11px;font:inherit;font-weight:400;color:inherit;background:white;border:1px solid #948e99;border-radius:7px}</style>\n<header><b><span>✳</span> Sia Sheng</b><small>TRAVEL JOURNAL</small><div class=\"actions\"><button id=\"upload\">＋ 添加照片</button><button id=\"exit\">关闭 ×</button></div></header>\n<h1>旅行相册 &nbsp;<em>On the road</em></h1><nav aria-label=\"地点\"></nav><nav id=\"years\" aria-label=\"年份\"></nav><div id=\"status\" role=\"status\"></div>\n<div id=\"wall\"></div>\n<footer><small id=\"count\"></small><span>左右滑动浏览 · 点击照片看大图</span><div><button id=\"prev\" aria-label=\"上一列\">←</button> <button id=\"next\" aria-label=\"下一列\">→</button></div></footer>\n<dialog id=\"viewer\"><img alt=\"\"><div><span></span><button id=\"delete\">移除</button><button id=\"dismiss\">关闭 ×</button></div></dialog>\n<dialog id=\"editor\"><form><b>添加旅行照片</b><div class=\"time\">时间<div><select id=\"yy\" aria-label=\"年份\" required></select><select id=\"mm\" aria-label=\"月份\" required><option value=\"\">月份</option></select></div></div><label>地点<input required placeholder=\"地点\" list=\"places\" pattern=\".*\\S.*\"><datalist id=\"places\"></datalist></label><label>选择照片（可多选）<input type=\"file\" multiple required accept=\"image/*\"></label><button type=\"button\">取消</button> <button>加入照片墙</button></form></dialog>\n";

if(key==='hiking')html=html.replaceAll('旅行','徒步').replace('TRAVEL JOURNAL','HIKING JOURNAL').replace('On the road','On the trail').replace('</footer>','</footer><p id="motto">'+L('用脚步丈量世界，徒步路线持续解锁中','Exploring the world on foot, one trail at a time.')+'</p>');
if(lang==='en')for(const [cn,en] of Object.entries({'时间':'Date','月份':'Month','年份':'Year','选择照片（可多选）':'Select photos','徒步相册':'Hiking','添加徒步照片':'Add hiking photos','＋ 添加照片':'+ Photos','关闭':'Close','旅行相册':'Travel','左右滑动浏览 · 点击照片看大图':'Scroll to browse · Click to enlarge','移除':'Remove','添加旅行照片':'Add travel photos','地点':'Place','取消':'Cancel','加入照片墙':'Save photos'}))html=html.replaceAll(cn,en);
root.innerHTML=html;
album.showModal();album.scrollTop=0;

const $=s=>root.querySelector(s),wall=$('#wall'),viewer=$('#viewer'),editor=$('#editor'),form=$('form');
let data=[],active;
let year='',selected='',cards=[],pos=0,target=0,tilt=0,down=null,moved=false,step=200,cols,loop,frame;
function draw(){
 const w=wall.clientWidth,h=wall.clientHeight,n=cards.length,rows=n>5||w<760&&n>1?2:1;
 cols=Math.ceil(n/rows);step=Math.min(w/(w<650?2.22:Math.min(4.65,cols+.6)),h/(rows*1.08),365);
 const height=Math.min(step*1.18,h/rows*.88),width=step*.94;
 loop=(cols-1)*step>w+step;const end=Math.max(0,(cols-w/step+.35)/2);
 $('#prev').parentElement.hidden=!loop&&!end;if(!loop)target=Math.min(end||.09,Math.max(-(end||.09),target));
 pos+=(target-pos)*.14;
 cards.forEach((card,i)=>{
 let r=Math.floor(i/cols),len=r?n-cols:cols,x=i%cols-(len-1)/2-pos;
 if(loop)x-=Math.round(x/len)*len;
 if(Math.abs(x)*step>w*.8+step){card.style.display='none';return}
 const d=x*step/(w/2),y=(r-(rows-1)/2)*(height+14);
 card.style.cssText='width:'+width+'px;height:'+height+'px;z-index:'+Math.round(20-Math.abs(d)*5)+';transform:translate(-50%,-50%) translate3d('+x*step+'px,'+(y+tilt*8)+'px,'+(-Math.min(170,w*.14)*d*d)+'px) rotateY('+d*29+'deg) rotateX('+tilt*4+'deg) rotate('+d*2+'deg)';
 });
 if(Math.abs(target-pos)>.001)request();
}
function request(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
function render(place='',y=''){
 selected=place;year=y;target=pos=tilt=0;wall.replaceChildren();$('#places').replaceChildren();
 function filters(nav,values,label,current,onPick){
 nav.replaceChildren();
 for(const value of ['',...values]){
 const btn=document.createElement('button');btn.textContent=value||label;
 btn.setAttribute('aria-pressed',String(value===current));btn.onclick=()=>onPick(value===current?'':value);nav.append(btn);
 }
 }
 const places=[...new Set(data.map(a=>a.place))];
 for(const name of places)$('#places').append(new Option(name,name));
 filters($('nav'),places,L('全部地点','All places'),place,p=>render(p,year));
 filters($('#years'),[...new Set(data.map(a=>a.date.slice(0,4)))].sort().reverse(),L('全部年份','All years'),year,v=>render(selected,v));
 wall.dataset.empty=data.length?L('没有匹配的照片，试试其他年份或地点','No matches. Try another year or place.'):L('点击「添加照片」，记录第一站','Add photos to start your journey');
 cards=data.filter(a=>(!place||a.place===place)&&(!year||a.date.startsWith(year))).map(a=>{
 const el=document.createElement('button');el.className='tile';el.innerHTML='<span class="print"><img draggable="false"><span class="label"><span></span><small></small></span></span>';
 el.querySelector('img').loading='lazy';el.querySelector('img').src=a.src;el.querySelector('img').alt=a.place;el.querySelector('.label span').textContent=a.place;el.querySelector('small').textContent=a.date.replaceAll('-','.');
 el.onclick=e=>{if(moved&&e.detail)return;viewer.querySelector('img').src=a.src;viewer.querySelector('span').textContent=a.place+' · '+a.date;active=a;$('#delete').hidden=!a.id;viewer.showModal()};
 wall.append(el);return el
 });$('#count').textContent=String(cards.length).padStart(2,'0')+' PHOTOS';draw()
}
wall.onpointerdown=e=>{down=[e.clientX,target];moved=false;e.target.setPointerCapture(e.pointerId)};
wall.onpointermove=e=>{
 if(down){const dx=e.clientX-down[0];if(Math.abs(dx)>5)moved=true;target=down[1]-dx/step}
 else if(e.pointerType==='mouse'){const d=e.clientX/wall.clientWidth-.5;tilt=(e.clientY-wall.getBoundingClientRect().top)/wall.clientHeight-.5;target=Math.round(target)+d*.45}
 request()
};
wall.onpointerup=wall.onpointercancel=()=>{down=null;target=Math.round(target);request()};
wall.onpointerleave=()=>{tilt=0;request()};
wall.onwheel=e=>{if(!loop&&cols*step<wall.clientWidth)return;e.preventDefault();target+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)/step;request()};
$('#prev').onclick=()=>{target=Math.round(target)-1;request()};$('#next').onclick=()=>{target=Math.round(target)+1;request()};
const msg=$('#status'), say=text=>msg.textContent=text;
wall.dataset.empty=L('点击「添加照片」，记录第一站','Add photos to start your journey');
$('#exit').onclick=()=>album.close();
$('#dismiss').onclick=()=>viewer.close();
const observer=new ResizeObserver(request);observer.observe(wall);
album.addEventListener('close',()=>{observer.disconnect();cancelAnimationFrame(frame);album.classList.remove('travel-open');album.replaceChildren()},{once:true});
const originals=key==='hiking'?walks.flatMap(([date,zh,en,list])=>list.split(' ').map(n=>({key,date,place:L(zh,en),src:'https://siasheng-media.ssheng0315-f1a.workers.dev/hike'+n+'.webp'}))):[];
function update(rows,p='',y=''){
 data=[...originals,...rows.filter(r=>r.key===key)].sort((a,b)=>a.date.localeCompare(b.date)).map(a=>({...a,date:a.date.slice(0,7)}));
 render(data.some(r=>r.place===p)?p:'',data.some(r=>r.date.startsWith(y))?y:'');
}
const err=()=>say(L('操作失败，请检查浏览器存储空间或文件格式。','Check storage or file format.'));
$('#delete').onclick=async()=>{
 if(!confirm(L('从相册移除这张照片？','Remove this photo?')))return;
 try{update(await storage(s=>s.delete(active.id)),selected,year);viewer.close();say(L('已移除','Removed'))}catch{viewer.close();err()}
};
const yy=$('#yy'),mm=$('#mm'),currentYear=new Date().getFullYear();
function yearsThrough(last){
 yy.replaceChildren();
 for(let i=last;i>=2020;i--)yy.append(new Option(i+L('年',''),String(i)));
 yy.append(new Option(L('更多年份…','More years…'),''));
}
yearsThrough(currentYear);
yy.onchange=()=>{if(!yy.value){const last=Number(yy.options[0].value);yearsThrough(last+10);yy.value=String(last+1)}};
for(let i=1;i<=12;i++)mm.append(new Option(i+L('月',''),String(i).padStart(2,'0')));
$('#upload').onclick=()=>{form.elements[2].value=selected;yy.value=year||String(currentYear);editor.showModal()};
form.querySelector('button').onclick=()=>editor.close();
async function save(batch,place){
 const rows=await storage(s=>batch.forEach(row=>s.put(row)));
 update(rows,place);say(L('已保存至当前浏览器，未公开','Saved in this browser'));
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
}
form.onsubmit=async e=>{
 e.preventDefault();const [,,p,f]=form.elements,place=p.value.trim(),date=yy.value+'-'+mm.value,files=[...f.files];
 editor.close();$('#upload').disabled=true;
 try{const batch=[];for(const file of files){
 say(L('正在保存 ','Saving ')+(batch.length+1)+' / '+files.length);
 batch.push({key,place,date,id:crypto.randomUUID(),src:await resize(file)});
 }await save(batch);form.reset()}catch{err()}finally{$('#upload').disabled=false}
};
update([]);say(L('正在读取相册…','Loading…'));
storage().then(rows=>{update(rows);say(L('你新添加的照片仅自己可见，保存在当前浏览器','Photos you add stay in this browser'))}).catch(err);

}
})();
