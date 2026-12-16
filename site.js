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
