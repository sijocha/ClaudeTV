// Petits outils DOM + composants partagés (cartes, rangées, aperçus).
import { state, CARD_STYLES } from './store.js';
import { landscapeOf, logoOf, fetchMeta } from './stremio.js';
import { enabledAddons } from './store.js';
import { getTrailer } from './trailers.js';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.entries(v).forEach(([sk, sv]) => (sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv)));
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'title' && tag !== 'iframe') el.setAttribute('aria-label', v); // pas d'infobulle au survol
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === undefined || c === null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function icon(name) {
  const paths = {
    play: 'M8 5v14l11-7z',
    info: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9a10 10 0 100 20 10 10 0 000-20z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
    check: 'M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
    left: 'M15.4 7.4L14 6l-6 6 6 6 1.4-1.4L10.8 12z',
    right: 'M8.6 16.6L10 18l6-6-6-6-1.4 1.4 4.6 4.6z',
    up: 'M7.4 15.4L12 10.8l4.6 4.6L18 14l-6-6-6 6z',
    down: 'M7.4 8.6L12 13.2l4.6-4.6L18 10l-6 6-6-6z',
    close: 'M19 6.4L17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
    volumeOff: 'M16.5 12A4.5 4.5 0 0014 8v2.2l2.5 2.5V12zm2.5 0a7 7 0 01-.6 2.8l1.5 1.5A9 9 0 0021 12a9 9 0 00-7-8.8v2.1a7 7 0 015 6.7zM4.3 3L3 4.3 7.7 9H3v6h4l5 5v-6.7l4.3 4.3a7 7 0 01-2.3 1.2v2.1a9 9 0 003.7-1.8l2 2 1.3-1.3L4.3 3zM12 4L9.9 6.1 12 8.2V4z',
    volumeOn: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 8v8a4.5 4.5 0 002.5-4zM14 3.2v2.1a7 7 0 010 13.4v2.1a9 9 0 000-17.6z',
    search: 'M15.5 14h-.8l-.3-.3a6.5 6.5 0 10-.7.7l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 110-9 4.5 4.5 0 010 9z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    movie: 'M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V4h-4z',
    antenna: 'M21 6h-7.59l3.29-3.29L16 2l-4 4-4-4-.71.71L10.59 6H3c-1.1 0-2 .89-2 2v12c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.11-.9-2-2-2zm0 14H3V8h18v12zM9 10v8l7-4z',
    tv: 'M21 3H3a2 2 0 00-2 2v12a2 2 0 002 2h5v2h8v-2h5a2 2 0 002-2V5a2 2 0 00-2-2zm0 14H3V5h18v12z',
    list: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
    gear: 'M19.1 12.9a7 7 0 000-1.8l2-1.6-2-3.4-2.4 1a7 7 0 00-1.6-.9L14.8 3h-4l-.4 2.6a7 7 0 00-1.6.9l-2.4-1-2 3.4 2 1.6a7 7 0 000 1.8l-2 1.6 2 3.4 2.4-1c.5.4 1 .7 1.6.9l.4 2.6h4l.4-2.6c.6-.2 1.1-.5 1.6-.9l2.4 1 2-3.4-2-1.6zM12.8 15.5a3.5 3.5 0 110-7 3.5 3.5 0 010 7z',
    puzzle: 'M20.5 11H19V7a2 2 0 00-2-2h-4V3.5a2.5 2.5 0 00-5 0V5H4a2 2 0 00-2 2v3.8h1.5a2.7 2.7 0 010 5.4H2V20a2 2 0 002 2h3.8v-1.5a2.7 2.7 0 015.4 0V22H17a2 2 0 002-2v-4h1.5a2.5 2.5 0 000-5z',
    copy: 'M16 1H4a2 2 0 00-2 2v14h2V3h12V1zm3 4H8a2 2 0 00-2 2v14a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2zm0 16H8V7h11v14z',
    external: 'M14 3v2h3.6l-9.8 9.8 1.4 1.4L19 6.4V10h2V3h-7zm5 16H5V5h7V3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7h-2v7z',
    star: 'M12 17.3l6.2 3.7-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.4 14l-1.6 7z',
    trash: 'M6 19a2 2 0 002 2h8a2 2 0 002-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  };
  const line = LINE[name];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (line) {
    // Icônes au trait : géométrie biseautée, techno minimaliste
    svg.setAttribute('class', 'icon ic-line');
    svg.innerHTML = typeof line === 'function' ? line() : `<path d="${line}"/>`;
    return svg;
  }
  svg.setAttribute('class', 'icon');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', paths[name] || '');
  svg.append(p);
  return svg;
}

const moireLine = () => {
  let c = '';
  for (let i = 1; i <= 5; i++) c += `<circle cx="12" cy="12" r="${i * 1.9}" stroke-width=".8"/><circle cx="13" cy="11.5" r="${i * 1.9}" stroke-width=".8"/>`;
  return c;
};
const LINE = {
  home: moireLine,
  house: 'M3.5 11L12 3.5l8.5 7.5M6 9v11h4.5v-6h3v6H18V9',
  movie: 'M5 4h14l2 2v12l-2 2H5l-2-2V6zM7.5 4v16M16.5 4v16M3 12h4.5M16.5 12H21',
  tv: 'M5 5h14l2 2v8l-2 2H5l-2-2V7zM8 21h8M7 9.5h6M7 12.5h9',
  antenna: 'M5 8h14l2 2v8l-2 2H5l-2-2v-8zM8 3.5l4 4 4-4M10 11.5v5l4-2.5z',
  search: 'M8 3h5l3 3v5l-3 3H8l-3-3V6zM15 14l6 6',
  list: 'M3.5 6h2M9 6h11.5M3.5 12h2M9 12h11.5M3.5 18h2M9 18h11.5',
  gear: 'M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4zM12 9l2.6 1.5v3L12 15l-2.6-1.5v-3z',
  play: 'M7 4.5v15l12-7.5z',
  info: 'M9 3h6l6 6v6l-6 6H9l-6-6V9zM12 11v6M12 7.5v.6',
  plus: 'M12 5v14M5 12h14',
  check: 'M4.5 12.5l4.5 4.5L19.5 6.5',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  close: 'M5.5 5.5l13 13M18.5 5.5l-13 13',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  puzzle: 'M4 8h4V6.5a2 2 0 014 0V8h4v4h1.5a2 2 0 010 4H16v4H4v-4h1.5a2 2 0 000-4H4z',
  copy: 'M8 8h11v12H8zM5 16V4h11',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  volumeOn: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11',
  volumeOff: 'M4 9h4l5-4v14l-5-4H4zM16.5 9.5l5 5M21.5 9.5l-5 5',
};

// Fenêtre plein écran (bande-annonce, lecteur) : le bouton Retour du téléphone la ferme aussi
// Pile des fenêtres ouvertes : un « Retour » ne ferme que celle du dessus
const overlayStack = [];
let ignorePops = 0;
window.addEventListener('popstate', () => {
  if (ignorePops > 0) { ignorePops--; return; }
  const top = overlayStack.pop();
  if (top) top.close();
});
export function resetOverlays() { overlayStack.length = 0; }
export function closeOnBack(close) {
  const entry = { close, done: false };
  history.pushState({ overlay: Date.now() + Math.random() }, '');
  entry.close = () => { if (entry.done) return; entry.done = true; close(); };
  overlayStack.push(entry);
  // Fermeture par un bouton : on retire l'entrée d'historique ajoutée, puis on rend la main (promesse)
  return () => new Promise((resolve) => {
    if (entry.done) return resolve();
    entry.done = true;
    const i = overlayStack.indexOf(entry);
    if (i >= 0) overlayStack.splice(i, 1);
    close();
    ignorePops++;
    let ok = false;
    const after = () => {
      if (ok) return;
      ok = true;
      window.removeEventListener('popstate', after);
      resolve();
    };
    window.addEventListener('popstate', after);
    history.back();
    setTimeout(() => { if (!ok) { ignorePops = Math.max(0, ignorePops - 1); after(); } }, 600);
  });
}

// Téléphone / petit écran tactile : pas de mode TV, mise en page mobile
export function isMobile() {
  return matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1024px)').matches;
}

export function go(path) {
  location.hash = '#' + path;
}

export function detailPath(meta) {
  return `/detail/${meta.type}/${encodeURIComponent(meta.id)}`;
}

export function toast(msg, ms = 2600) {
  const t = h('div', { class: 'toast' }, msg);
  (document.fullscreenElement || document.body).append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 400);
  }, ms);
}

export function ytEmbedUrl(id, { muted = true, controls = false, start = 0 } = {}) {
  const p = new URLSearchParams({
    autoplay: '1',
    mute: muted ? '1' : '0',
    controls: controls ? '1' : '0',
    loop: '1',
    playlist: id,
    modestbranding: '1',
    playsinline: '1',
    rel: '0',
    iv_load_policy: '3',
    cc_load_policy: '0',
    fs: '0',
    hl: 'fr',
    disablekb: controls ? '0' : '1',
    enablejsapi: '1',
    origin: location.origin,
  });
  if (start) p.set('start', String(start));
  return `https://www.youtube-nocookie.com/embed/${id}?${p}`;
}

// Envoie une commande au lecteur YouTube embarqué (mute/unMute/...)
export function ytCommand(iframe, func) {
  try {
    iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
  } catch (e) {
    /* ignore */
  }
}

// Chrome n'autorise le son automatique qu'après une première interaction avec la page.
// Avant ça, l'extrait démarre muet et le son s'active à la première touche / clic / bouton de manette.
const pendingUnmute = new Set();
function hasActivation() {
  return !navigator.userActivation || navigator.userActivation.hasBeenActive;
}
export function unlockSound() {
  pendingUnmute.forEach((iframe) => {
    if (!document.body.contains(iframe)) return;
    ytCommand(iframe, 'unMute');
    try {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [100] }), '*');
    } catch (e) {
      /* ignore */
    }
  });
  pendingUnmute.clear();
}
['keydown', 'pointerdown'].forEach((ev) => window.addEventListener(ev, () => pendingUnmute.size && setTimeout(unlockSound, 50), true));

export function trailerLayer(ytId, { muted = true, start = 8 } = {}) {
  const forceMute = !muted && !hasActivation();
  const iframe = h('iframe', {
    class: 'yt-bg',
    src: ytEmbedUrl(ytId, { muted: muted || forceMute, start }),
    allow: 'autoplay; encrypted-media; picture-in-picture',
    tabindex: '-1',
    title: 'Bande-annonce',
  });
  if (forceMute) pendingUnmute.add(iframe);

  // On n'affiche la vidéo que lorsqu'elle tourne vraiment, une fois passé le bandeau titre de YouTube,
  // et on la masque avant l'écran de fin / pendant les chargements : jamais d'interface du lecteur visible.
  let shown = false;
  let duration = 0;
  const setShown = (v) => {
    if (v === shown) return;
    shown = v;
    iframe.classList.toggle('visible', v);
  };
  const onMsg = (e) => {
    if (e.source !== iframe.contentWindow || typeof e.data !== 'string') return;
    let d;
    try {
      d = JSON.parse(e.data);
    } catch (err) {
      return;
    }
    const info = d.info || {};
    if (typeof info.duration === 'number' && info.duration > 0) duration = info.duration;
    const state = info.playerState !== undefined ? info.playerState : d.event === 'onStateChange' ? d.info : undefined;
    const t = typeof info.currentTime === 'number' ? info.currentTime : null;
    if (state === 0 || state === 2 || state === 3 || state === 5) setShown(false); // fin, pause, chargement
    if (t !== null) {
      const nearEnd = duration && t > duration - 3;
      if (nearEnd) setShown(false);
      else if (t >= start + 2.6) setShown(true);
    }
  };
  window.addEventListener('message', onMsg);
  iframe.addEventListener('load', () => {
    try {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: ytId, channel: 'widget' }), '*');
    } catch (err) {
      /* ignore */
    }
  });
  const cleanup = new MutationObserver(() => {
    if (!document.body.contains(iframe)) {
      window.removeEventListener('message', onMsg);
      cleanup.disconnect();
    }
  });
  setTimeout(() => cleanup.observe(document.body, { childList: true, subtree: true }), 0);
  // Sécurité : redemande le son une fois le lecteur prêt
  if (!muted && !forceMute) setTimeout(() => ytCommand(iframe, 'unMute'), 2500);
  return iframe;
}

// --- Cartes ---
function cardImage(meta, style) {
  if (style === 'landscape') return landscapeOf(meta);
  return meta.poster || landscapeOf(meta);
}

export function card(meta, style, extra = {}) {
  const lib = !!state.library[meta.id];
  const img = cardImage(meta, style);
  const el = h(
    'a',
    {
      class: `card card-${style}${lib ? ' in-library' : ''}`,
      href: '#' + detailPath(meta),
      tabindex: '0',
      'data-focus': '1',
      title: meta.name,
    },
    h('div', { class: 'card-img' },
      img ? h('img', { src: img, alt: '', loading: 'lazy', onerror: (e) => e.target.classList.add('broken') }) : null,
      style === 'landscape'
        ? h('div', { class: 'card-logo' }, logoOf(meta) ? h('img', { src: logoOf(meta), alt: meta.name, loading: 'lazy', onerror: (e) => e.target.replaceWith(h('span', {}, meta.name)) }) : h('span', {}, meta.name))
        : null,
      extra.progress ? h('div', { class: 'card-progress' }, h('i', { style: { width: Math.round(extra.progress * 100) + '%' } })) : null,
      lib ? h('div', { class: 'card-badge' }, icon('check')) : null
    ),
    style === 'compact' || extra.caption ? h('div', { class: 'card-caption' }, h('b', {}, meta.name), extra.caption ? h('small', {}, extra.caption) : meta.releaseInfo ? h('small', {}, meta.releaseInfo) : null) : null
  );
  el.__meta = meta;
  if (extra.href) el.setAttribute('href', '#' + extra.href);
  attachPreview(el, meta, style);
  return el;
}

// --- Aperçu façon Netflix au survol / focus prolongé ---
let previewTimer = null;
let previewEl = null;

export function closePreview() {
  clearTimeout(previewTimer);
  if (previewEl) {
    const p = previewEl;
    previewEl = null;
    p.classList.remove('show');
    setTimeout(() => p.remove(), 250);
  }
}

// En mode « fond plein écran », la page d'accueil enregistre ici la fonction qui affiche le titre sélectionné.
let focusHandler = null;
export function setFocusHandler(fn) {
  focusHandler = fn;
}

function attachPreview(el, meta, style) {
  const start = () => {
    if (state.settings.previewMode === 'backdrop' && focusHandler && el.closest('#view .home') && !isMobile()) {
      clearTimeout(previewTimer);
      // Petit délai pour ne pas lancer une bande-annonce à chaque tuile survolée en défilant vite
      previewTimer = setTimeout(() => focusHandler && focusHandler(meta), 250);
      return;
    }
    if (!state.settings.focusTrailer || style === 'wall' || state.settings.previewMode === 'backdrop' || isMobile()) return; // jamais d'aperçu dans la tuile en mode TV
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => openPreview(el, meta), state.settings.trailerDelay * 1000);
  };
  const stop = (e) => {
    clearTimeout(previewTimer);
    if (previewEl && e && e.relatedTarget && previewEl.contains(e.relatedTarget)) return;
    if (previewEl && previewEl.__anchor === el) closePreview();
  };
  el.addEventListener('mouseenter', start);
  el.addEventListener('mouseleave', stop);
  el.addEventListener('focus', start);
  el.addEventListener('blur', stop);
}

async function openPreview(anchor, meta) {
  closePreview();
  if (!document.body.contains(anchor)) return;
  const r = anchor.getBoundingClientRect();
  const w = Math.max(r.width * 1.5, 320);
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
  const top = Math.max(8, r.top + r.height / 2 - (w * 9) / 16 / 2 - 40);
  const media = h('div', { class: 'preview-media' }, h('img', { src: landscapeOf(meta), alt: '' }));
  const lib = !!state.library[meta.id];
  const p = h(
    'div',
    { class: 'preview', style: { left: left + 'px', top: top + 'px', width: w + 'px' }, onmouseleave: () => closePreview() },
    media,
    h('div', { class: 'preview-body' },
      h('div', { class: 'preview-actions' },
        h('a', { class: 'round primary', href: '#' + detailPath(meta) + '?play=1', title: 'Lecture' }, icon('play')),
        h('span', { class: 'round', title: lib ? 'Dans ma liste' : 'Ma liste' }, icon(lib ? 'check' : 'plus')),
        h('a', { class: 'round push', href: '#' + detailPath(meta), title: 'Plus d’infos' }, icon('down'))
      ),
      h('b', { class: 'preview-title' }, meta.name),
      h('div', { class: 'preview-meta' },
        meta.imdbRating ? h('span', { class: 'rating' }, icon('star'), meta.imdbRating) : null,
        meta.releaseInfo ? h('span', {}, meta.releaseInfo) : null,
        meta.type === 'series' ? h('span', { class: 'pill' }, 'Série') : null
      ),
      meta.genres ? h('div', { class: 'preview-genres' }, (meta.genres || []).slice(0, 3).join(' • ')) : null
    )
  );
  p.__anchor = anchor;
  p.querySelector('.round:not(.primary):not(.push)').addEventListener('click', async () => {
    const { toggleLibrary } = await import('./store.js');
    const now = toggleLibrary(meta);
    toast(now ? 'Ajouté à Ma liste' : 'Retiré de Ma liste');
    closePreview();
  });
  document.body.append(p);
  previewEl = p;
  requestAnimationFrame(() => p.classList.add('show'));

  const [tr, full] = await Promise.all([
    getTrailer(meta).catch(() => null),
    meta.genres ? null : fetchMeta(enabledAddons(), meta.type, meta.id).catch(() => null),
  ]);
  if (full && full.genres && !p.querySelector('.preview-genres')) p.querySelector('.preview-body').append(h('div', { class: 'preview-genres' }, full.genres.slice(0, 3).join(' • ')));
  const yt = tr && tr.ytId;
  if (yt && previewEl === p) media.append(trailerLayer(yt, { muted: state.settings.trailerMuted }));
}

// --- Rangée de catalogue ---
export function row(title, items, { style, moreHref, cardExtra } = {}) {
  style = style || state.settings.cardStyle;
  const cards = items.map((m) => card(m, style, cardExtra ? cardExtra(m) : {}));
  // Grosse tuile « Voir + » en fin de rangée (option des réglages)
  if (moreHref && state.settings.showMore) {
    cards.push(h('a', { class: `card card-${style} card-more`, href: '#' + moreHref, 'data-focus': '1', tabindex: '0' },
      h('div', { class: 'card-img' }, h('span', { class: 'more-plus' }, '+'), h('b', {}, 'Voir +'))));
  }
  const head = h('div', { class: 'row-head' }, h('h2', {}, title));
  if (style === 'wall') {
    return h('section', { class: 'row row-wall' }, head, h('div', { class: 'wall' }, cards));
  }
  const track = h('div', { class: 'track' }, cards);
  const scroll = (dir) => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: 'smooth' });
  return h('section', { class: `row row-${style}` },
    head,
    h('div', { class: 'track-wrap' },
      h('button', { class: 'arrow arrow-left', onclick: () => scroll(-1), tabindex: '-1', 'aria-label': 'Précédent' }, icon('left')),
      track,
      h('button', { class: 'arrow arrow-right', onclick: () => scroll(1), tabindex: '-1', 'aria-label': 'Suivant' }, icon('right'))
    )
  );
}

export function skeletonRow(title, style) {
  style = style || state.settings.cardStyle;
  const n = style === 'landscape' ? 6 : 10;
  return h('section', { class: `row row-${style} loading` },
    h('div', { class: 'row-head' }, h('h2', {}, title)),
    h('div', { class: 'track-wrap' }, h('div', { class: 'track' }, Array.from({ length: n }, () => h('div', { class: `card card-${style} skeleton` }, h('div', { class: 'card-img' })))))
  );
}

export function cardStyleOptions(selected, includeDefault) {
  const opts = includeDefault ? [['', 'Par défaut']] : [];
  return opts.concat(Object.entries(CARD_STYLES)).map(([v, l]) => h('option', { value: v, selected: v === selected }, l));
}

export function emptyState(title, text, action) {
  return h('div', { class: 'empty' }, h('h2', {}, title), text ? h('p', {}, text) : null, action || null);
}

// Feuille qui monte du bas (façon Nuvio) : languette, glisser vers le bas pour fermer, options cochées
export function sheet({ title, options = [], value, onPick, content } = {}) {
  let closed = false;
  const openedAt = performance.now();
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const list = options.length
    ? h('div', { class: 'sheet-list' }, options.map((o) => h('button', {
        class: 'sheet-opt' + (o.value === value ? ' on' : ''), 'data-focus': '1',
        onclick: () => performance.now() - openedAt > 400 && close().then(() => onPick && onPick(o.value)),
      }, h('span', { class: 'so-label' }, o.label, o.sub ? h('small', {}, o.sub) : null), o.value === value ? icon('check') : null)))
    : null;
  const grab = h('div', { class: 'sheet-grab' }, h('i'));
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-label': title || '' },
    grab,
    title ? h('h3', { class: 'sheet-title' }, title) : null,
    list,
    content || null
  );
  const wrap = h('div', { class: 'sheet-wrap' }, backdrop, panel);
  const finish = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', release);
    wrap.classList.add('out');
    setTimeout(() => { wrap.remove(); if (!document.querySelector('.sheet-wrap')) document.documentElement.classList.remove('sheet-open'); }, 260);
  };
  const close = closeOnBack(finish);
  const onKey = (e) => {
    if (e.key === 'Escape' || e.key === 'Backspace' && !e.target.closest('input')) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  // le relâchement du doigt qui a ouvert la feuille (appui long) ne doit pas la refermer
  backdrop.addEventListener('click', () => performance.now() - openedAt > 450 && close());
  // Glisser vers le bas : depuis la languette, le titre, ou la liste quand elle est tout en haut
  let startY = null;
  let dy = 0;
  let t0 = 0;
  panel.addEventListener('pointerdown', (e) => {
    const scroller = e.target.closest('.sheet-list');
    if (scroller && scroller.scrollTop > 0) return;
    if (e.target.closest('input, textarea, select')) return;
    startY = e.clientY;
    dy = 0;
    t0 = performance.now();
  });
  const onMove = (e) => {
    if (startY === null || closed) return;
    dy = Math.max(0, e.clientY - startY);
    if (dy > 6) {
      panel.style.transition = 'none';
      panel.style.transform = `translateY(${dy}px)`;
      backdrop.style.opacity = String(Math.max(0, 1 - dy / 400));
    }
  };
  window.addEventListener('pointermove', onMove);
  const release = () => {
    if (startY === null) return;
    const v = dy / Math.max(1, performance.now() - t0);
    startY = null;
    panel.style.transition = '';
    backdrop.style.opacity = '';
    if (dy > 110 || (dy > 40 && v > 0.6)) {
      panel.style.transform = 'translateY(110%)';
      close();
    } else panel.style.transform = '';
    if (dy > 6) {
      // pas de clic accidentel sur l'option sous le doigt après un glissé
      panel.addEventListener('click', (ev) => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
    }
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  (document.fullscreenElement || document.querySelector('.player') || document.body).append(wrap);
  document.documentElement.classList.add('sheet-open'); // pas de « tirer pour actualiser » pendant le glissé
  document.addEventListener('keydown', onKey, true);
  setTimeout(() => (panel.querySelector('.sheet-opt.on') || panel.querySelector('[data-focus], input, button'))?.focus(), 60);
  const on = panel.querySelector('.sheet-opt.on');
  if (on) setTimeout(() => on.scrollIntoView({ block: 'center' }), 0);
  return close;
}

// Bouton déroulant qui ouvre une feuille (catalogue, genre, tri…)
export function dropdown(label, getOptions, getValue, onPick, title) {
  const b = h('button', { class: 'dropdown', 'data-focus': '1', type: 'button' });
  const draw = () => {
    const cur = getOptions().find((o) => o.value === getValue());
    b.replaceChildren(h('span', {}, cur ? cur.label : label), icon('down'));
  };
  b.onclick = () => sheet({ title: title || label, options: getOptions(), value: getValue(), onPick: (v) => { onPick(v); draw(); } });
  draw();
  b.redraw = draw;
  return b;
}
