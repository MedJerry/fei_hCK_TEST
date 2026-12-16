(() => {
'use strict';

/* ───────────── helpers ───────────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

const store = {
  get(k, d) { try { const v = localStorage.getItem('seek.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('seek.' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}

const trim = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toString();
function fmtCount(n) {
  n = Number(n);
  if (!isFinite(n)) return '';
  if (n >= 1e7) return trim(n / 1e7) + ' crore';
  if (n >= 1e5) return trim(n / 1e5) + ' lakh';
  if (n >= 1e3) return trim(n / 1e3) + 'K';
  return String(n);
}
function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const units = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hr'], [60, 'min']];
  for (const [n, l] of units) {
    if (s >= n) {
      const k = Math.floor(s / n);
      return (l === 'hr' || l === 'min') ? `${k} ${l} ago` : `${k} ${l}${k > 1 ? 's' : ''} ago`;
    }
  }
  return 'just now';
}
function fmtDur(t) {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}
const durRe = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;
function parseDur(s) {
  const m = durRe.exec(s || '');
  if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
}
const ptDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
const isShort = (v) => v.dur <= 60 || (v.dur <= 180 && /#shorts?\b/i.test(v.title + ' ' + v.desc));
const validId = (id) => /^[\w-]{11}$/.test(id || '');

/* ───────────── icons ───────────── */
const P = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ic = {
  home: P('M12 5.69l5 4.5V18h-2v-6H9v6H7v-7.81l5-4.5M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3z'),
  homeF: P('M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z'),
  bell: P('M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z'),
  search: P('M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z'),
  mic: P('M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z'),
  compass: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 2a8 8 0 110 16 8 8 0 010-16z"/><path d="M16 8l-2.2 5.8L8 16l2.2-5.8L16 8z"/></svg>',
  back: P('M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z'),
  close: P('M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z'),
  history: P('M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z'),
  upleft: P('M5 15h2V8.41L18.59 20 20 18.59 8.41 7H15V5H5v10z'),
  more: P('M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z'),
  like: P('M9 21h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2zM9 9l4.34-4.34L12 10h9v2l-3 7H9V9zM1 9h4v12H1z'),
  likeF: P('M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z'),
  share: P('M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z'),
  down: P('M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z'),
  up: P('M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z'),
};
const logo = (big) => `<svg class="logo${big ? ' big' : ''}" viewBox="0 0 554 554" aria-hidden="true" fill="none" stroke="#f1f1f1" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"><circle cx="277" cy="277" r="235"/><path d="M215 192L366 277L215 362Z" stroke-width="28"/><path d="M457 302L453 319M446 342L439 359M426 380L415 394M398 412L384 423M361 438L344 445M321 453L303 456"/></svg>`;

/* ───────────── API ───────────── */
class ApiError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }
const CACHE_TTL = 30 * 60 * 1000;

function trackUnits(n) {
  const d = ptDate();
  const u = store.get('units', { d, n: 0 });
  if (u.d !== d) { u.d = d; u.n = 0; }
  u.n += n;
  store.set('units', u);
}

async function api(endpoint, params = {}, opts = {}) {
  const key = opts.key || store.get('key', '');
  if (!key) throw new ApiError('nokey');
  const url = new URL('https://www.googleapis.com/youtube/v3/' + endpoint);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') url.searchParams.set(k, v);
  const useCache = opts.cache !== false;
  const ck = 'seek.c:' + url.search;
  if (useCache) {
    try {
      const c = JSON.parse(sessionStorage.getItem(ck));
      if (c && Date.now() - c.t < CACHE_TTL) return c.d;
    } catch { /* no cache */ }
  }
  url.searchParams.set('key', key);
  let res;
  try { res = await fetch(url); } catch { throw new ApiError('network'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = data?.error?.errors?.[0]?.reason || 'error';
    const msg = data?.error?.message || '';
    throw new ApiError(/API key not valid/i.test(msg) ? 'keyInvalid' : reason, msg);
  }
  trackUnits(endpoint === 'search' ? 100 : 1);
  if (useCache) {
    try { sessionStorage.setItem(ck, JSON.stringify({ t: Date.now(), d: data })); }
    catch {
      try { Object.keys(sessionStorage).filter((k) => k.startsWith('seek.c:')).forEach((k) => sessionStorage.removeItem(k)); } catch { /* ignore */ }
    }
  }
  return data;
}

function errMsg(e) {
  switch (e && e.code) {
    case 'quotaExceeded': return 'Daily YouTube API limit reached. It resets every day around 1 pm IST.';
    case 'keyInvalid': return 'Your API key is not valid. Check it in Account.';
    case 'nokey': return 'Add your YouTube API key in Account first.';
    case 'accessNotConfigured': return 'YouTube Data API v3 is not enabled for this key. Enable it in Google Cloud Console.';
    case 'ipRefererBlocked': return 'This key is restricted to other websites. Add this site to the key’s allowed websites.';
    case 'commentsDisabled': return 'Comments are turned off for this video.';
    case 'network': return 'No internet connection.';
    default: return 'Something went wrong. Try again.';
  }
}

async function videoDetails(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const d = await api('videos', { part: 'snippet,contentDetails,statistics', id: ids.slice(i, i + 50).join(','), maxResults: 50 });
    for (const v of d.items || []) {
      const s = v.snippet, st = v.statistics || {}, th = s.thumbnails || {};
      out[v.id] = {
        id: v.id, title: s.title, desc: s.description || '', channelId: s.channelId, channel: s.channelTitle,
        published: s.publishedAt, live: s.liveBroadcastContent === 'live',
        dur: parseDur(v.contentDetails && v.contentDetails.duration),
        views: st.viewCount, likes: st.likeCount, comments: st.commentCount,
        thumb: (th.maxres || th.high || th.medium || {}).url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      };
    }
  }
  return out;
}

async function channelInfo(ids) {
  let av = store.get('avatars', {});
  const need = [...new Set(ids)].filter((id) => id && !av[id]);
  for (let i = 0; i < need.length; i += 50) {
    const d = await api('channels', { part: 'snippet', id: need.slice(i, i + 50).join(','), maxResults: 50 });
    for (const c of d.items || []) {
      const t = c.snippet.thumbnails || {};
      av[c.id] = { img: (t.default || t.medium || {}).url || '', handle: c.snippet.customUrl || '', title: c.snippet.title };
    }
  }
  const keys = Object.keys(av);
  if (keys.length > 300) { const trimmed = {}; keys.slice(-300).forEach((k) => { trimmed[k] = av[k]; }); av = trimmed; }
  store.set('avatars', av);
  return av;
}

async function fetchResults(q, mode, token) {
  const MIN = mode === 'shorts' ? 8 : 10;
  let items = [], next = token || null, tries = 0;
  do {
    const p = {
      part: 'snippet', type: 'video', q, maxResults: 25, regionCode: 'IN',
      safeSearch: store.get('strict', true) ? 'strict' : 'moderate',
      videoEmbeddable: 'true', pageToken: next,
    };
    if (mode === 'shorts') { p.q = q + ' #shorts'; p.videoDuration = 'short'; }
    if (mode === 'recent') p.order = 'date';
    if (mode === 'long') p.videoDuration = 'long';
    const s = await api('search', p);
    const ids = (s.items || []).map((i) => i.id && i.id.videoId).filter(Boolean);
    const det = await videoDetails(ids);
    let got = ids.map((id) => det[id]).filter(Boolean);
    got = mode === 'shorts' ? got.filter((v) => v.dur > 0 && isShort(v)) : got.filter((v) => v.live || (v.dur > 0 && !isShort(v)));
    const have = new Set(items.map((v) => v.id));
    items = items.concat(got.filter((v) => !have.has(v.id)));
    next = s.nextPageToken || null;
    tries++;
  } while (items.length < MIN && next && tries < 2);
  await channelInfo(items.map((v) => v.channelId)).catch(() => {});
  return { items, next };
}

async function fetchComments(id, token) {
  const d = await api('commentThreads', { part: 'snippet', videoId: id, maxResults: 20, order: 'relevance', textFormat: 'plainText', pageToken: token });
  const items = (d.items || []).map((t) => {
    const c = t.snippet.topLevelComment.snippet;
    return { author: c.authorDisplayName, img: c.authorProfileImageUrl, text: c.textDisplay, likes: c.likeCount, at: c.publishedAt };
  });
  return { items, next: d.nextPageToken || null };
}

/* ───────────── local data ───────────── */
const watchedSet = () => new Set(store.get('watched', []));
function markWatched(id) {
  const a = store.get('watched', []);
  if (!a.includes(id)) { a.push(id); store.set('watched', a.slice(-500)); }
}
function addHistory(q) {
  const h = store.get('history', []).filter((x) => x.toLowerCase() !== q.toLowerCase());
  h.unshift(q);
  store.set('history', h.slice(0, 30));
}
const isSub = (id) => store.get('subs', []).some((s) => s.id === id);
function toggleSub(c) {
  let subs = store.get('subs', []);
  if (subs.some((s) => s.id === c.id)) { subs = subs.filter((s) => s.id !== c.id); toast('Unsubscribed from ' + c.title); }
  else { subs.unshift(c); toast('Subscribed to ' + c.title); }
  store.set('subs', subs);
}
function chInfo(v) {
  const a = store.get('avatars', {})[v.channelId] || {};
  return { id: v.channelId, title: v.channel, img: a.img || '', handle: a.handle || '' };
}

/* ───────────── router ───────────── */
let renderId = 0;
let navCount = 0;
const state = { results: null };
const cardIndex = new Map();

function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const i = raw.indexOf('?');
  return { path: i < 0 ? raw : raw.slice(0, i), params: new URLSearchParams(i < 0 ? '' : raw.slice(i + 1)) };
}
function go(path, params, replace) {
  const h = '#' + path + (params ? '?' + new URLSearchParams(params).toString() : '');
  if (replace) location.replace(h); else location.hash = h;
}
function back() { if (navCount > 0) history.back(); else go('/', null, true); }

/* ───────────── shared UI ───────────── */
const bottomNav = (active) => `<nav class="bnav">
  <a href="#/" class="${active === 'home' ? 'on' : ''}" aria-label="Home">${active === 'home' ? ic.homeF : ic.home}</a>
  <a href="#/account" class="${active === 'account' ? 'on' : ''}" aria-label="Account"><span class="avatar-s">S</span></a>
</nav>`;
const tabs = (a) => `<nav class="tabs"><a class="tab ${a === 'home' ? 'on' : ''}" href="#/">Home</a><a class="tab ${a === 'subs' ? 'on' : ''}" href="#/subs">Subscriptions</a></nav>`;
const topbar = () => `<header class="top"><div class="brand">${logo()}<span>Freiheit</span></div>
  <div class="top-actions"><button class="icon" id="bell" aria-label="Subscriptions">${ic.bell}</button><button class="icon" id="srch" aria-label="Search">${ic.search}</button></div></header>`;
function bindTop() {
  $('#bell').onclick = () => go('/subs');
  $('#srch').onclick = () => go('/search');
}

const skel = (n) => Array.from({ length: n }, () => `<div class="vcard"><div class="vthumb sk"></div><div class="vrow"><div class="av sk"></div><div class="vtxt"><div class="sk" style="height:16px;width:85%;margin:4px 0 8px;border-radius:4px"></div><div class="sk" style="height:12px;width:55%;border-radius:4px"></div></div></div></div>`).join('');

function errBox(e) {
  const needKey = e && (e.code === 'nokey' || e.code === 'keyInvalid');
  return `<div class="errbox"><p>${esc(errMsg(e))}</p>${needKey ? '<a class="btn" href="#/account">Open Account</a>' : '<button class="btn" id="retry">Try again</button>'}</div>`;
}
function bindRetry() { const r = $('#retry'); if (r) r.onclick = () => render(); }

function avatar(a, name) {
  return a && a.img ? `<img class="av" src="${esc(a.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="av ph">${esc((name || '?').trim().charAt(0).toUpperCase())}</span>`;
}
const metaLine = (v) => [v.channel, v.views != null ? fmtCount(v.views) + ' views' : '', v.published ? ago(v.published) : ''].filter(Boolean).join(' · ');

function cardHTML(v, av, seen) {
  const a = av[v.channelId];
  return `<article class="vcard${seen.has(v.id) ? ' seen' : ''}">
    <a class="vthumb" href="#/watch?v=${v.id}"><img src="${esc(v.thumb)}" alt="" loading="lazy"><span class="dur${v.live ? ' live' : ''}">${v.live ? 'LIVE' : fmtDur(v.dur)}</span></a>
    <div class="vrow">
      <a href="#/watch?v=${v.id}" tabindex="-1" aria-hidden="true">${avatar(a, v.channel)}</a>
      <a class="vtxt" href="#/watch?v=${v.id}"><h3>${esc(v.title)}</h3><p>${esc(metaLine(v))}</p></a>
      <button class="kebab" data-id="${v.id}" aria-label="More options">${ic.more}</button>
    </div></article>`;
}
function shortCard(v, i) {
  return `<article class="sitem"><a class="sthumb" href="#/shorts?i=${i}"><img src="${esc(v.thumb)}" alt="" loading="lazy"><span class="dur">${fmtDur(v.dur)}</span></a>
    <h3>${esc(v.title)}</h3><p>${esc(v.channel)}${v.views != null ? ' · ' + esc(fmtCount(v.views)) + ' views' : ''}</p></article>`;
}

function sheet(title, html) {
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="scrim"></div><section class="sheet" role="dialog" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="icon close" aria-label="Close">${ic.close}</button></header><div class="sbody">${html}</div></section>`;
  document.body.appendChild(el);
  document.body.classList.add('noscroll');
  const close = () => { el.remove(); if (!$('.sheet-wrap') && !$('.sv')) document.body.classList.remove('noscroll'); };
  $('.scrim', el).onclick = close;
  $('.close', el).onclick = close;
  return { el, close };
}
function actionSheet(items) {
  const s = sheet('Options', `<div class="sheet-actions">${items.map((it, i) => `<button data-i="${i}">${esc(it[0])}</button>`).join('')}</div>`);
  $$('.sheet-actions button', s.el).forEach((b) => { b.onclick = () => { s.close(); items[+b.dataset.i][1](); }; });
}
function videoMenu(v) {
  if (!v) return;
  actionSheet([
    [isSub(v.channelId) ? `Unsubscribe from ${v.channel}` : `Subscribe to ${v.channel}`, () => toggleSub(chInfo(v))],
    ['Copy link', () => copyLink(v.id)],
    ['Open on YouTube', () => window.open(`https://www.youtube.com/watch?v=${v.id}`, '_blank', 'noopener')],
  ]);
}
function copyLink(id) {
  const url = 'https://youtu.be/' + id;
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast(url));
  else toast(url);
}
function shareVideo(v) {
  const url = 'https://youtu.be/' + v.id;
  if (navigator.share) navigator.share({ title: v.title, url }).catch(() => {});
  else copyLink(v.id);
}
function voiceSearch(cb) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Voice search is not supported in this browser');
  const r = new SR();
  r.lang = 'en-IN'; r.interimResults = false; r.maxAlternatives = 1;
  r.onresult = (e) => cb(e.results[0][0].transcript);
  r.onerror = (e) => toast(e.error === 'not-allowed' ? 'Allow microphone access to use voice search' : 'Could not hear that. Try again.');
  try { r.start(); toast('Listening…'); } catch { /* already running */ }
}
function doSearch(q) {
  q = (q || '').trim();
  if (!q) return;
  addHistory(q);
  go('/results', { q, m: 'all' });
}

/* ───────────── player (YouTube IFrame API) ───────────── */
let player = null;
let ytPromise = null;
function loadYT() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytPromise) return ytPromise;
  ytPromise = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytPromise = null; rej(new Error('yt')); };
    window.onYouTubeIframeAPIReady = res;
    document.head.appendChild(s);
  });
  return ytPromise;
}
function stopPlayer() {
  if (player) { try { player.destroy(); } catch { /* ignore */ } player = null; }
}
async function startPlayer(id, rid) {
  try {
    await loadYT();
    if (rid !== renderId || !$('#yt')) return;
    player = new YT.Player('yt', {
      videoId: id, width: '100%', height: '100%',
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, fs: 1, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady: (e) => { try { e.target.playVideo(); } catch { /* needs a tap */ } },
        onStateChange: (e) => {
          if (e.data === 1) markWatched(id);
          if (e.data === 0) { try { e.target.stopVideo(); } catch { /* ignore */ } } // no end-screen suggestions
        },
        onError: () => {
          const box = $('.perr');
          if (box) box.hidden = false;
        },
      },
    });
  } catch {
    const y = $('#yt');
    if (y) y.outerHTML = `<iframe id="yt" src="https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  }
}

/* ───────────── views ───────────── */
function viewHome() {
  app.innerHTML = `${topbar()}${tabs('home')}
    <section class="hero">${logo(true)}
      <div class="searchrow">
        <button class="round" id="compass" aria-label="Search">${ic.compass}</button>
        <button class="pill" id="pill">Search videos</button>
        <button class="round" id="mic" aria-label="Voice search">${ic.mic}</button>
      </div>
    </section>${bottomNav('home')}`;
  bindTop();
  $('#compass').onclick = $('#pill').onclick = () => go('/search');
  $('#mic').onclick = () => voiceSearch(doSearch);
}

function viewSearch(prefill) {
  app.innerHTML = `<header class="sbar"><button class="icon" id="back" aria-label="Back">${ic.back}</button>
    <form id="sf" class="sinput"><input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" placeholder="Search videos" value="${esc(prefill)}"></form>
    <button class="round sm" id="mic" aria-label="Voice search">${ic.mic}</button></header>
    <ul class="hist" id="hist"></ul><div id="hfoot"></div>`;
  const input = $('#q');
  const hist = $('#hist');
  const draw = () => {
    const typed = input.value.trim();
    const t = typed.toLowerCase();
    const all = store.get('history', []);
    const hs = all.filter((h) => !t || h.toLowerCase().includes(t));
    let html = '';
    if (typed) html += `<li data-q="${esc(typed)}"><span class="lead">${ic.search}</span><span class="txt">${esc(typed)}</span><button class="fill" data-fill="${esc(typed)}" aria-label="Edit">${ic.upleft}</button></li>`;
    html += hs.filter((h) => h.toLowerCase() !== t).map((h) => `<li data-q="${esc(h)}"><span class="lead">${ic.history}</span><span class="txt">${esc(h)}</span><button class="fill" data-fill="${esc(h)}" aria-label="Put in search box">${ic.upleft}</button></li>`).join('');
    hist.innerHTML = html;
    $('#hfoot').innerHTML = !typed && all.length ? '<button class="linkbtn" id="clr">Clear search history</button>' : '';
    const c = $('#clr');
    if (c) c.onclick = () => { store.set('history', []); draw(); };
  };
  hist.onclick = (e) => {
    const f = e.target.closest('.fill');
    if (f) { input.value = f.dataset.fill; input.focus(); draw(); return; }
    const li = e.target.closest('li');
    if (li) doSearch(li.dataset.q);
  };
  input.oninput = draw;
  $('#sf').onsubmit = (e) => { e.preventDefault(); doSearch(input.value); };
  $('#back').onclick = back;
  $('#mic').onclick = () => voiceSearch(doSearch);
  draw();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

const MODES = [['all', 'All'], ['shorts', 'Shorts'], ['unwatched', 'Unwatched'], ['recent', 'Recently uploaded'], ['long', 'Long videos']];

async function viewResults(q, mode) {
  const rid = renderId;
  if (!MODES.some((m) => m[0] === mode)) mode = 'all';
  if (!q) return go('/search', null, true);
  const base = mode === 'unwatched' ? 'all' : mode;
  const sig = q + '|' + base;
  const savedY = state.results && state.results.sig === sig ? state.results.scrollY : 0;
  if (state.results) state.results.ready = false;

  app.innerHTML = `<header class="sbar"><button class="icon" id="back" aria-label="Back">${ic.back}</button>
    <button class="rpill" id="rp" aria-label="Edit search"><span>${esc(q)}</span><i class="x" id="rx" role="button" aria-label="Clear">${ic.close}</i></button>
    <button class="round sm" id="mic" aria-label="Voice search">${ic.mic}</button>
    <button class="icon" id="rmore" aria-label="More">${ic.more}</button></header>
    <div class="chips">${MODES.map(([k, l]) => `<button class="chip${k === mode ? ' on' : ''}" data-m="${k}">${l}</button>`).join('')}</div>
    <div id="list" class="vlist">${skel(4)}</div><div id="more"></div>${bottomNav('home')}`;
  $('#back').onclick = () => go('/', null, true);
  $('#rp').onclick = (e) => { if (e.target.closest('#rx')) go('/search'); else go('/search', { q }); };
  $('#mic').onclick = () => voiceSearch(doSearch);
  $('#rmore').onclick = () => actionSheet([
    ['Change API key', () => go('/account')],
    ['Clear search history', () => { store.set('history', []); toast('Search history cleared'); }],
  ]);
  $$('.chip').forEach((b) => { b.onclick = () => go('/results', { q, m: b.dataset.m }, true); });
  const list = $('#list');
  list.addEventListener('click', (e) => {
    const k = e.target.closest('.kebab');
    if (k) { e.preventDefault(); videoMenu(cardIndex.get(k.dataset.id)); }
  });

  if (!state.results || state.results.sig !== sig) {
    state.results = { sig, q, items: [], next: null, scrollY: 0, ready: false };
    try {
      const r = await fetchResults(q, base);
      if (rid !== renderId) return;
      state.results.items = r.items;
      state.results.next = r.next;
    } catch (e) {
      if (rid !== renderId) return;
      state.results = null;
      list.className = '';
      list.innerHTML = errBox(e);
      bindRetry();
      return;
    }
  }

  const R = state.results;
  const paint = () => {
    const av = store.get('avatars', {});
    const seen = watchedSet();
    const items = mode === 'unwatched' ? R.items.filter((v) => !seen.has(v.id)) : R.items;
    items.forEach((v) => cardIndex.set(v.id, v));
    if (!items.length) {
      list.className = '';
      list.innerHTML = `<div class="errbox"><p>${R.items.length ? 'You have watched everything loaded so far.' : 'No results. Try different words.'}</p></div>`;
    } else if (base === 'shorts') {
      list.className = 'sgrid';
      list.innerHTML = items.map((v) => shortCard(v, R.items.indexOf(v))).join('');
    } else {
      list.className = 'vlist';
      list.innerHTML = items.map((v) => cardHTML(v, av, seen)).join('');
    }
    $('#more').innerHTML = R.next ? '<button class="moreb" id="moreb">Load more</button>' : '';
    const mb = $('#moreb');
    if (mb) {
      mb.onclick = async () => {
        mb.disabled = true; mb.textContent = 'Loading…';
        try {
          const r = await fetchResults(q, base, R.next);
          if (rid !== renderId) return;
          const have = new Set(R.items.map((x) => x.id));
          R.items.push(...r.items.filter((x) => !have.has(x.id)));
          R.next = r.next;
          paint();
        } catch (e) {
          if (rid !== renderId) return;
          toast(errMsg(e));
          mb.disabled = false; mb.textContent = 'Load more';
        }
      };
    }
  };
  paint();
  window.scrollTo(0, savedY || 0);
  R.ready = true;
}

async function viewSubs() {
  const rid = renderId;
  const subs = store.get('subs', []);
  app.innerHTML = `${topbar()}${tabs('subs')}<div id="list" class="vlist"></div>${bottomNav('home')}`;
  bindTop();
  const list = $('#list');
  if (!subs.length) {
    list.className = '';
    list.innerHTML = '<div class="errbox"><p>Subscribe to a channel from a video page. Its latest uploads will show up here.</p></div>';
    return;
  }
  list.innerHTML = skel(3);
  try {
    const lists = await Promise.all(subs.map((s) =>
      api('playlistItems', { part: 'contentDetails', playlistId: 'UU' + s.id.slice(2), maxResults: 6 })
        .then((d) => (d.items || []).map((i) => ({ id: i.contentDetails.videoId, at: i.contentDetails.videoPublishedAt || '' })))
        .catch(() => [])));
    const all = lists.flat().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
    const det = await videoDetails(all.map((x) => x.id));
    const items = all.map((x) => det[x.id]).filter((v) => v && (v.live || (v.dur > 0 && !isShort(v))));
    await channelInfo(items.map((v) => v.channelId)).catch(() => {});
    if (rid !== renderId) return;
    items.forEach((v) => cardIndex.set(v.id, v));
    if (!items.length) { list.className = ''; list.innerHTML = '<div class="errbox"><p>No new videos from your subscriptions.</p></div>'; return; }
    const av = store.get('avatars', {});
    const seen = watchedSet();
    list.innerHTML = items.map((v) => cardHTML(v, av, seen)).join('');
    list.addEventListener('click', (e) => {
      const k = e.target.closest('.kebab');
      if (k) { e.preventDefault(); videoMenu(cardIndex.get(k.dataset.id)); }
    });
  } catch (e) {
    if (rid !== renderId) return;
    list.className = '';
    list.innerHTML = errBox(e);
    bindRetry();
  }
}

async function viewWatch(id) {
  const rid = renderId;
  if (!validId(id)) return go('/', null, true);
  app.innerHTML = `<div class="wplayer">
      <div class="wtop"><button class="icon" id="wback" aria-label="Close player">${ic.down}</button></div>
      <div class="pbox"><div id="yt"></div>
        <div class="perr" hidden><p>This video can’t be played here.</p><a class="btn" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">Open on YouTube</a></div></div>
    </div>
    <div class="wbody" id="wbody"><div class="sk" style="height:22px;width:90%;border-radius:4px;margin-bottom:10px"></div><div class="sk" style="height:14px;width:60%;border-radius:4px"></div></div>`;
  $('#wback').onclick = back;
  startPlayer(id, rid);
  try {
    const d = await videoDetails([id]);
    const v = d[id];
    if (!v) throw new ApiError('notFound');
    const chs = await channelInfo([v.channelId]).catch(() => store.get('avatars', {}));
    if (rid !== renderId) return;
    paintWatch(v, chs[v.channelId] || {}, rid);
  } catch (e) {
    if (rid !== renderId) return;
    $('#wbody').innerHTML = errBox(e);
    bindRetry();
  }
}

const TS = /\b(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\b/g;
function fmtDesc(text) {
  return String(text).split(/(https?:\/\/\S+)/g).map((part, i) => {
    if (i % 2) return `<a href="${esc(part)}" target="_blank" rel="noopener noreferrer">${esc(part)}</a>`;
    return esc(part).replace(TS, (m, h, mi, s) => `<button class="ts" data-t="${(+h || 0) * 3600 + (+mi) * 60 + (+s)}">${m}</button>`);
  }).join('').replace(/\n/g, '<br>');
}

function paintWatch(v, ch, rid) {
  const tag = (v.title + ' ' + v.desc).match(/#[\p{L}\p{N}_]+/u);
  const liked = store.get('liked', []).includes(v.id);
  const disliked = store.get('disliked', []).includes(v.id);
  const handle = ch.handle || v.channel;
  const stats = [handle, v.likes != null ? fmtCount(v.likes) + ' likes' : '', v.views != null ? fmtCount(v.views) + ' views' : '', ago(v.published)].filter(Boolean).join(' · ');
  $('#wbody').innerHTML = `
    <h1 class="wtitle">${esc(v.title)}</h1>
    <div class="wmeta">${esc(stats)}${tag ? ' ' + esc(tag[0]) : ''}<button class="more" id="dmore">more</button></div>
    <div class="desc" id="desc" hidden>${fmtDesc(v.desc || 'No description.')}</div>
    <div class="chrow">
      ${avatar(ch, v.channel)}
      <button class="pillbtn${isSub(v.channelId) ? ' on' : ''}" id="sub">${isSub(v.channelId) ? 'Subscribed' : 'Subscribe'}</button>
      <span class="sp"></span>
      <button class="act${liked ? ' on' : ''}" id="like" aria-label="Like" aria-pressed="${liked}">${liked ? ic.likeF : ic.like}</button>
      <button class="act flip${disliked ? ' on' : ''}" id="dislike" aria-label="Dislike" aria-pressed="${disliked}">${disliked ? ic.likeF : ic.like}</button>
      <button class="act" id="share" aria-label="Share">${ic.share}</button>
      <button class="act" id="vmore" aria-label="More">${ic.more}</button>
    </div>
    <div id="cwrap"></div>`;
  $('#dmore').onclick = () => {
    const d = $('#desc');
    d.hidden = !d.hidden;
    $('#dmore').textContent = d.hidden ? 'more' : 'less';
  };
  $('#desc').onclick = (e) => {
    const b = e.target.closest('.ts');
    if (b && player && player.seekTo) { player.seekTo(+b.dataset.t, true); window.scrollTo(0, 0); }
  };
  $('#sub').onclick = () => {
    toggleSub({ id: v.channelId, title: v.channel, img: ch.img || '', handle: ch.handle || '' });
    const on = isSub(v.channelId);
    $('#sub').textContent = on ? 'Subscribed' : 'Subscribe';
    $('#sub').classList.toggle('on', on);
  };
  const flag = (key, other) => {
    let a = store.get(key, []);
    let b = store.get(other, []);
    a = a.includes(v.id) ? a.filter((x) => x !== v.id) : [...a, v.id];
    b = b.filter((x) => x !== v.id);
    store.set(key, a.slice(-500)); store.set(other, b);
    paintWatch(v, ch, rid);
  };
  $('#like').onclick = () => flag('liked', 'disliked');
  $('#dislike').onclick = () => flag('disliked', 'liked');
  $('#share').onclick = () => shareVideo(v);
  $('#vmore').onclick = () => actionSheet([
    ['Copy link', () => copyLink(v.id)],
    ['Open on YouTube', () => window.open(`https://www.youtube.com/watch?v=${v.id}`, '_blank', 'noopener')],
  ]);
  loadCommentsCard(v, rid);
}

async function loadCommentsCard(v, rid) {
  const wrap = $('#cwrap');
  if (!wrap) return;
  if (v._c) return renderCommentsCard(v);
  wrap.innerHTML = '<div class="ccard"><h4>Comments</h4><div class="cprev"><div class="sk" style="height:14px;width:70%;border-radius:4px"></div></div></div>';
  try {
    v._c = await fetchComments(v.id);
  } catch (e) {
    if (rid !== renderId) return;
    wrap.innerHTML = `<div class="ccard"><h4>Comments</h4><p class="muted" style="margin:0">${esc(errMsg(e))}</p></div>`;
    return;
  }
  if (rid !== renderId) return;
  renderCommentsCard(v);
}
function renderCommentsCard(v) {
  const wrap = $('#cwrap');
  if (!wrap) return;
  const first = v._c.items[0];
  wrap.innerHTML = `<button class="ccard" id="cbtn"><h4>Comments${v.comments != null ? `<span>${esc(fmtCount(v.comments))}</span>` : ''}</h4>
    <div class="cprev">${first ? `${avatar({ img: first.img }, first.author)}<p>${esc(first.text.replace(/\s+/g, ' '))}</p>` : '<p class="muted">No comments yet.</p>'}</div></button>`;
  $('#cbtn').onclick = () => openComments(v);
}
function openComments(v) {
  const s = sheet('Comments' + (v.comments != null ? ' ' + fmtCount(v.comments) : ''), '<div class="cl"></div><div class="cmore"></div>');
  const list = $('.cl', s.el), more = $('.cmore', s.el);
  const add = (items) => {
    list.insertAdjacentHTML('beforeend', items.map((c) => `<div class="cm">${avatar({ img: c.img }, c.author)}<div><b>${esc(c.author)}</b><small>${esc(ago(c.at))}</small><p>${esc(c.text).replace(/\n/g, '<br>')}</p>${c.likes ? `<div class="lk">${esc(fmtCount(c.likes))} likes</div>` : ''}</div></div>`).join(''));
  };
  const foot = () => {
    more.innerHTML = v._c.next ? '<button class="moreb" id="cm">Show more</button>' : '';
    const b = $('#cm', s.el);
    if (b) b.onclick = async () => {
      b.disabled = true; b.textContent = 'Loading…';
      try {
        const r = await fetchComments(v.id, v._c.next);
        v._c.next = r.next;
        v._c.items.push(...r.items);
        add(r.items);
        foot();
      } catch (e) { toast(errMsg(e)); b.disabled = false; b.textContent = 'Show more'; }
    };
  };
  add(v._c.items);
  foot();
}

function viewShorts(index) {
  const R = state.results;
  if (!R || !R.sig.endsWith('|shorts') || !R.items.length) return go('/', null, true);
  const items = R.items;
  index = Math.min(Math.max(+index || 0, 0), items.length - 1);
  document.body.classList.add('noscroll');
  app.innerHTML = `<div class="sv" id="sv">
      ${items.map((v, i) => `<section class="slide" data-i="${i}" data-id="${v.id}"><img class="sbg" src="${esc(v.thumb)}" alt=""><div class="cap"><b>${esc(v.channel)}</b><span>${esc(v.title)}</span></div></section>`).join('')}
      <section class="slide end">${R.next ? '<button class="btn" id="svmore">Load more Shorts</button>' : `<p>No more Shorts for “${esc(R.q)}”.</p>`}</section>
    </div>
    <button class="icon sv-back" id="svback" aria-label="Back">${ic.back}</button>
    <div class="sv-nav"><button class="icon" id="svup" aria-label="Previous">${ic.up}</button><button class="icon" id="svdown" aria-label="Next">${ic.down}</button></div>`;
  const sv = $('#sv');
  const slides = $$('.slide', sv);
  let cur = index;
  const clear = () => $$('.slide iframe', sv).forEach((f) => f.remove());
  const activate = (slide) => {
    clear();
    if (slide.classList.contains('end')) return;
    cur = +slide.dataset.i;
    const id = slide.dataset.id;
    markWatched(id);
    const f = document.createElement('iframe');
    f.src = `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1&loop=1&playlist=${id}`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.title = 'Short';
    slide.appendChild(f);
  };
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting && e.intersectionRatio >= 0.6) activate(e.target); });
  }, { root: sv, threshold: [0.6] });
  slides.forEach((s) => io.observe(s));
  slides[index].scrollIntoView({ block: 'start' });
  const step = (d) => { const t = slides[Math.min(Math.max(cur + d, 0), slides.length - 1)]; t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $('#svup').onclick = () => step(-1);
  $('#svdown').onclick = () => step(1);
  $('#svback').onclick = back;
  const rid = renderId;
  const mb = $('#svmore');
  if (mb) mb.onclick = async () => {
    mb.disabled = true; mb.textContent = 'Loading…';
    try {
      const prev = R.items.length;
      const r = await fetchResults(R.q, 'shorts', R.next);
      if (rid !== renderId) return;
      const have = new Set(R.items.map((x) => x.id));
      R.items.push(...r.items.filter((x) => !have.has(x.id)));
      R.next = r.next;
      viewShorts(R.items.length > prev ? prev : prev - 1);
    } catch (e) {
      if (rid !== renderId) return;
      toast(errMsg(e));
      mb.disabled = false; mb.textContent = 'Load more Shorts';
    }
  };
}

function bindKeyForm(onSaved) {
  const input = $('#k'), btn = $('#ksave'), msg = $('#kmsg');
  const submit = async () => {
    const k = input.value.trim();
    if (!/^[\w-]{20,}$/.test(k)) { msg.className = 'msg bad'; msg.textContent = 'That does not look like an API key.'; return; }
    btn.disabled = true; msg.className = 'msg'; msg.textContent = 'Checking…';
    try {
      await api('videos', { part: 'id', id: 'dQw4w9WgXcQ' }, { key: k, cache: false });
    } catch (e) {
      if (e.code !== 'quotaExceeded') {
        btn.disabled = false; msg.className = 'msg bad'; msg.textContent = errMsg(e);
        return;
      }
    }
    store.set('key', k);
    toast('API key saved');
    onSaved();
  };
  btn.onclick = submit;
  input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
}

function viewSetup() {
  app.innerHTML = `<div class="setup">${logo(true)}<h1>Add your YouTube API key</h1>
    <ol><li>Open <a href="https://console.cloud.google.com/" target="_blank" rel="noopener">Google Cloud Console</a> and create a project.</li>
    <li>Enable <b>YouTube Data API v3</b>.</li>
    <li>Create credentials, choose API key, and paste it here.</li></ol>
    <div class="field"><input id="k" type="password" autocomplete="off" placeholder="Paste API key" aria-label="API key"><button class="btn" id="ksave">Start</button></div>
    <p class="msg" id="kmsg"></p>
    <p class="muted small">The key stays in this browser. The only place it is sent is YouTube.</p></div>`;
  bindKeyForm(() => render());
}

function viewAccount() {
  const key = store.get('key', '');
  const subs = store.get('subs', []);
  const strict = store.get('strict', true);
  const u = store.get('units', { d: '', n: 0 });
  const used = u.d === ptDate() ? u.n : 0;
  const masked = key ? key.slice(0, 4) + '••••••••' + key.slice(-4) : 'Not set';
  const nh = store.get('history', []).length, nw = store.get('watched', []).length;
  app.innerHTML = `<header class="top"><div class="brand">${logo()}<span>Account</span></div></header>
    <div class="acct">
      <div class="card"><h2>YouTube API key</h2><p>Saved on this device only. Current: ${esc(masked)}</p>
        <div class="field"><input id="k" type="password" autocomplete="off" placeholder="Paste new key" aria-label="New API key"><button class="btn" id="ksave">Save</button></div><p class="msg" id="kmsg"></p></div>
      <div class="card"><div class="row"><div><h2>Strict safe search</h2><p style="margin:0">Hides videos YouTube marks as mature.</p></div>
        <label class="sw"><input type="checkbox" id="strict" ${strict ? 'checked' : ''} aria-label="Strict safe search"><i></i></label></div></div>
      <div class="card"><h2>Today’s API use on this device</h2><p style="margin:0">About ${used.toLocaleString('en-IN')} of 10,000 units. A search costs 100 units, most other things 1. The limit resets every day around 1 pm IST.</p></div>
      <div class="card"><h2>Subscriptions</h2>${subs.length ? subs.map((s) => `<div class="subrow">${avatar(s, s.title)}<span class="nm">${esc(s.title)}</span><button class="btn ghost" data-unsub="${esc(s.id)}">Unsubscribe</button></div>`).join('') : '<p style="margin:0">None yet. Subscribe from a video page.</p>'}</div>
      <div class="card"><h2>On this device</h2><div class="stack">
        <button class="btn ghost" id="clh">Clear search history (${nh})</button>
        <button class="btn ghost" id="clw">Clear watch history (${nw})</button></div></div>
    </div>${bottomNav('account')}`;
  bindKeyForm(() => viewAccount());
  $('#strict').onchange = (e) => { store.set('strict', e.target.checked); state.results = null; toast(e.target.checked ? 'Strict safe search on' : 'Strict safe search off'); };
  $('#clh').onclick = () => { store.set('history', []); toast('Search history cleared'); viewAccount(); };
  $('#clw').onclick = () => { store.set('watched', []); toast('Watch history cleared'); viewAccount(); };
  $$('[data-unsub]').forEach((b) => { b.onclick = () => { store.set('subs', store.get('subs', []).filter((s) => s.id !== b.dataset.unsub)); viewAccount(); }; });
}

/* ───────────── render ───────────── */
function render() {
  renderId++;
  stopPlayer();
  $$('.sheet-wrap').forEach((e) => e.remove());
  document.body.classList.remove('noscroll');
  window.scrollTo(0, 0);
  const { path, params } = parseHash();
  if (!store.get('key', '')) return viewSetup();
  switch (path) {
    case '/search': return viewSearch(params.get('q') || '');
    case '/results': return viewResults((params.get('q') || '').trim(), params.get('m') || 'all');
    case '/watch': return viewWatch(params.get('v'));
    case '/shorts': return viewShorts(params.get('i'));
    case '/subs': return viewSubs();
    case '/account': return viewAccount();
    default: return viewHome();
  }
}

window.addEventListener('hashchange', () => { navCount++; render(); });
let scrollTick = false;
window.addEventListener('scroll', () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    scrollTick = false;
    if (state.results && state.results.ready && parseHash().path === '/results') state.results.scrollY = window.scrollY;
  });
}, { passive: true });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
}

render();
})();
