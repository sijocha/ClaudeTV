// Point d'entrée : thème, menu, routeur, navigation clavier, PWA.
import { state, onChange, emit, THEMES, FONTS, DEFAULT_ADDONS, listProfiles, switchProfile, currentProfile } from './store.js';
import { fetchManifest, normalizeManifestUrl } from './stremio.js';
import { h, icon, closePreview, unlockSound, toast, resetOverlays } from './ui.js';
import { renderHome, renderCatalog } from './views/home.js';
import { renderDetail, renderCompany } from './views/detail.js';
import { renderSearch, renderLibrary } from './views/search.js';
import { renderSettings } from './views/settings.js';
import { renderPerson } from './views/person.js';
import { renderTv } from './views/tv.js';
import { initSouffle } from './souffle.js';
import { brandMark, brandWord, playIntro, ambience, grainUrl, loader, appReady } from './brand.js';

const view = document.getElementById('view');
const nav = document.getElementById('nav');

// --- Couleurs dérivées : lisibilité garantie (WCAG) quel que soit le thème ---
function hexRgb(hx) {
  const v = hx.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
}
function lum(hx) {
  return hexRgb(hx).map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
}
function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return '#' + A.map((c, i) => Math.round(c + (B[i] - c) * t).toString(16).padStart(2, '0')).join('');
}
// Accent utilisable comme couleur de texte sur le fond (≥ 4.5:1)
function readableOn(color, bg, toward) {
  let t = 0;
  let c = color;
  while (contrast(c, bg) < 4.5 && t < 1) {
    t += 0.05;
    c = mix(color, toward, t);
  }
  return c;
}

// --- Thème ---
const CARD_W = { S: 120, M: 160, L: 210 };
function applyTheme() {
  const s = state.settings;
  const t = THEMES[s.theme] || THEMES.netflix;
  const r = document.documentElement.style;
  r.setProperty('--bg', t.bg);
  r.setProperty('--surface', t.surface);
  r.setProperty('--text', t.text);
  r.setProperty('--muted', t.muted);
  const accent = /^#[0-9a-f]{6}$/i.test(s.accent || '') ? s.accent : t.accent;
  r.setProperty('--accent', accent);
  // Texte posé SUR l'accent (badges, interrupteurs, VF) : noir ou blanc selon le meilleur contraste
  r.setProperty('--accent-ink', contrast(accent, '#000000') >= contrast(accent, '#ffffff') ? '#0b0b0d' : '#ffffff');
  // Accent utilisé COMME texte sur le fond
  r.setProperty('--accent-text', readableOn(accent, t.bg, t.text));
  r.setProperty('--radius', s.radius + 'px');
  r.setProperty('--font', (FONTS[s.font] || FONTS.modern).css);
  r.setProperty('--title-font', (FONTS[s.titleFont] || FONTS.modern).css);
  r.setProperty('--card-w', CARD_W[s.cardSize] + 'px');
  document.body.dataset.nav = s.nav;
  document.body.classList.toggle('mobile', matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1024px)').matches);
  document.body.classList.toggle('light', s.theme === 'light' || !!t.light);
  document.body.classList.toggle('flat', !!t.flat);
  document.body.classList.toggle('techno', !!t.techno);
  document.body.classList.toggle('glass', !!t.glass);
  document.body.classList.toggle('ambient', !!t.ambient && s.animations);
  document.body.dataset.theme = s.theme;
  document.body.classList.toggle('tiles-chamfer', s.tileShape !== 'round');
  document.body.classList.toggle('no-anim', !s.animations);
  document.body.classList.toggle('no-blur', !s.blur);
  document.body.classList.toggle('nav-nolabels', s.navLabels === false);
  document.querySelector('meta[name=theme-color]').setAttribute('content', t.bg);
}

// --- Menu ---
export const LINKS = [
  ['/', 'Accueil', 'home'],
  ['/movies', 'Films', 'movie'],
  ['/series', 'Séries', 'tv'],
  ['/tv', 'TV', 'antenna'],
  ['/search', 'Recherche', 'search'],
  ['/library', 'Ma liste', 'list'],
  ['/settings', 'Réglages', 'gear'],
];

// Le menu est construit une seule fois : une pastille glisse d'un bouton à l'autre (survol, sélection, page active)
let navBuilt = false;
function placePill(target, instant) {
  const links = nav.querySelector('.nav-links');
  const pill = links && links.querySelector('.nav-pill');
  if (!pill) return;
  if (!target) {
    pill.style.opacity = '0';
    return;
  }
  const lr = links.getBoundingClientRect();
  const tr = target.getBoundingClientRect();
  if (instant) pill.style.transition = 'none';
  pill.style.opacity = '1';
  pill.style.width = tr.width + 'px';
  pill.style.height = tr.height + 'px';
  pill.style.transform = `translate(${tr.left - lr.left}px, ${tr.top - lr.top}px)`;
  if (instant) requestAnimationFrame(() => (pill.style.transition = ''));
}
function activeLink() {
  return nav.querySelector('.nav-link.active');
}
function renderNav() {
  const path = currentPath();
  if (!navBuilt) {
    navBuilt = true;
    const links = h('div', { class: 'nav-links' },
      h('span', { class: 'nav-pill', 'aria-hidden': 'true' }),
      LINKS.map(([href, label, ic]) => {
        const ico = icon(ic);
        const clean = icon(ic);
        ico.classList.add('ic-warp');
        clean.classList.add('ic-clean');
        const a = h('a', { class: 'nav-link' + (href === '/' ? ' nav-home' : ''), href: '#' + href, 'data-focus': '1', 'data-path': href, 'aria-label': label }, h('span', { class: 'ic-stack' }, ico, clean), href === '/' ? icon('house') : null, h('span', { class: 'nav-label' }, label));
        a.addEventListener('mouseenter', () => { links.classList.add('pointing'); placePill(a); });
        a.addEventListener('focus', () => { links.classList.add('pointing'); placePill(a); });
        return a;
      })
    );
    const back = () => {
      links.classList.remove('pointing');
      placePill(activeLink());
    };
    links.addEventListener('mouseleave', () => !links.contains(document.activeElement) && back());
    // Téléphone : appui long sur la barre puis glisser le doigt d'une icône à l'autre (la pastille suit le doigt)
    let pressTimer = null;
    let dragging = false;
    let hovered = null;
    let swallowClick = false;
    // Barre horizontale (portrait) ou rail vertical (paysage) : on suit l'axe de la barre
    const vertical = () => getComputedStyle(links).flexDirection.startsWith('column');
    const linkAt = (x, y) => {
      const v = vertical();
      return [...links.querySelectorAll('.nav-link:not([hidden])')].find((l) => {
        const r = l.getBoundingClientRect();
        return v ? y >= r.top && y <= r.bottom : x >= r.left && x <= r.right;
      });
    };
    let lastY = 0;
    const follow = (x, y = lastY) => {
      lastY = y;
      const pill = links.querySelector('.nav-pill');
      const lr = links.getBoundingClientRect();
      if (vertical()) {
        const ph = parseFloat(pill.style.height) || 50;
        const top = Math.min(Math.max(y - lr.top - ph / 2, 0), lr.height - ph);
        pill.style.transform = `translate(${pill.style.transform.match(/\(\s*([-\d.]+)px/)?.[1] || 0}px, ${top}px)`;
      } else {
        const w = parseFloat(pill.style.width) || 60;
        const left = Math.min(Math.max(x - lr.left - w / 2, 0), lr.width - w);
        pill.style.transform = `translate(${left}px, ${pill.style.transform.match(/,\s*([-\d.]+)px/)?.[1] || 0}px)`;
      }
      const l = linkAt(x, y);
      if (l !== hovered) {
        hovered && hovered.classList.remove('drag-over');
        hovered = l;
        if (l) {
          l.classList.add('drag-over');
          if (!vertical()) pill.style.width = l.getBoundingClientRect().width + 'px';
          if (navigator.vibrate) navigator.vibrate(6);
        }
      }
    };
    const touchAt = (x, y) => {
      const r = nav.getBoundingClientRect();
      nav.style.setProperty('--tx', (x - r.left) + 'px');
      nav.style.setProperty('--ty', (y - r.top) + 'px');
    };
    links.addEventListener('pointerdown', (e) => {
      if (!document.body.classList.contains('mobile') || e.pointerType === 'mouse') return;
      clearTimeout(pressTimer);
      const x = e.clientX;
      const y0 = e.clientY;
      touchAt(e.clientX, e.clientY);
      nav.classList.add('touching');
      const onActive = e.target.closest('.nav-link.active');
      pressTimer = setTimeout(() => {
        dragging = true;
        links.classList.add('dragging');
        nav.classList.add('dragging');
        try { links.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (navigator.vibrate) navigator.vibrate(12);
        follow(x, y0);
      }, onActive ? 140 : 260);
    });
    links.addEventListener('pointermove', (e) => {
      if (nav.classList.contains('touching')) touchAt(e.clientX, e.clientY);
      if (dragging) {
        e.preventDefault();
        follow(e.clientX, e.clientY);
      }
    });
    const endDrag = (e) => {
      clearTimeout(pressTimer);
      nav.classList.remove('touching');
      if (!dragging) {
        const l = e && e.type === 'pointerup' && e.target.closest('.nav-link');
        if (l) { l.classList.remove('pop'); void l.offsetWidth; l.classList.add('pop'); }
        return;
      }
      nav.classList.remove('dragging');
      dragging = false;
      swallowClick = true;
      setTimeout(() => (swallowClick = false), 400);
      links.classList.remove('dragging');
      const target = hovered;
      hovered && hovered.classList.remove('drag-over');
      hovered = null;
      if (target) { target.classList.remove('pop'); void target.offsetWidth; target.classList.add('pop'); location.hash = target.getAttribute('href'); }
      else placePill(activeLink());
    };
    links.addEventListener('pointerup', endDrag);
    links.addEventListener('pointercancel', endDrag);
    links.addEventListener('click', (e) => { if (swallowClick) { e.preventDefault(); e.stopPropagation(); } }, true);
    links.addEventListener('contextmenu', (e) => document.body.classList.contains('mobile') && e.preventDefault());
    links.addEventListener('focusout', (e) => !links.contains(e.relatedTarget) && back());
    nav.replaceChildren(
      h('a', { class: 'brand', href: '#/', tabindex: '-1', 'aria-label': 'Moire' }, brandMark(), brandWord('brand-text', 0.5)),
      links,
      h('button', { class: 'nav-profile', 'data-focus': '1', 'aria-label': 'Changer de profil', onclick: () => profilePicker() })
    );
    initSouffle(nav, links);
    window.addEventListener('resize', () => placePill(links.contains(document.activeElement) ? document.activeElement : activeLink(), true));
    document.fonts && document.fonts.ready.then(() => placePill(activeLink(), true));
  }
  // Ordre des icônes choisi dans les réglages
  const linksEl = nav.querySelector('.nav-links');
  const order = state.settings.navOrder || [];
  [...linksEl.querySelectorAll('.nav-link')]
    .sort((a, b) => (order.indexOf(a.dataset.path) + 1 || 99) - (order.indexOf(b.dataset.path) + 1 || 99))
    .forEach((a) => linksEl.append(a));
  const tvLink = nav.querySelector('.nav-link[data-path="/tv"]');
  if (tvLink) tvLink.hidden = !showTvTab();
  nav.querySelectorAll('.nav-link').forEach((a) => {
    const href = a.dataset.path;
    a.classList.toggle('active', href === '/' ? path === '/' : path.startsWith(href));
  });
  const links = nav.querySelector('.nav-links');
  if (!links.contains(document.activeElement)) placePill(activeLink());
  drawProfileButton();
}

function showTvTab() {
  const m = state.settings.tvTab || 'auto';
  if (m === 'off') return false;
  if (m === 'on') return true;
  return state.addons.some((a) => a.enabled && (a.manifest.catalogs || []).some((c) => c.type === 'tv' || c.type === 'channel'));
}

function drawProfileButton() {
  const b = nav.querySelector('.nav-profile');
  if (!b) return;
  const p = currentProfile();
  b.hidden = listProfiles().length < 2;
  document.body.classList.toggle('has-profiles', !b.hidden);
  b.replaceChildren(h('span', { class: 'avatar', style: { '--pc': p.color } }, (p.name || '?').trim().charAt(0).toUpperCase()));
}

// « Qui regarde ? »
function profilePicker() {
  document.querySelector('.profile-picker')?.remove();
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  const el = h('div', { class: 'profile-picker', role: 'dialog' },
    h('div', { class: 'pp-inner' },
      brandMark('pp-mark'),
      h('h1', {}, 'Qui regarde ?'),
      h('div', { class: 'pp-list' }, listProfiles().map((p) => h('button', {
        class: 'pp-item' + (p.id === state.profileId ? ' current' : ''), 'data-focus': '1',
        onclick: () => { close(); if (p.id !== state.profileId) { switchProfile(p.id); toast('Profil : ' + p.name); } },
      }, h('span', { class: 'avatar big', style: { '--pc': p.color } }, (p.name || '?').trim().charAt(0).toUpperCase()), h('b', {}, p.name)))),
      h('a', { class: 'btn ghost', href: '#/settings/profiles', 'data-focus': '1', onclick: close }, 'Gérer les profils')
    )
  );
  document.body.append(el);
  setTimeout(() => (el.querySelector('.pp-item.current') || el.querySelector('.pp-item'))?.focus(), 50);
}

window.addEventListener('scroll', () => document.body.classList.toggle('scrolled', window.scrollY > 30), { passive: true });
// Bascule téléphone <-> ordinateur (rotation, redimensionnement) : on réapplique la mise en page
matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1024px)').addEventListener('change', () => { applyTheme(); route(); });

// --- Routeur ---
function currentPath() {
  return (location.hash.slice(1) || '/').split('?')[0];
}

let lastRoute = '';
function route() {
  closePreview();
  document.querySelectorAll('.sheet-wrap, .sources, .modal').forEach((e) => e.remove());
  resetOverlays();
  document.documentElement.classList.remove('sheet-open');
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const query = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  const samePage = lastRoute === path;
  lastRoute = path;
  view.replaceChildren();
  if (!samePage) window.scrollTo(0, 0);
  renderNav();
  document.body.dataset.page = parts[0] || 'home';

  if (parts[0] && !['movies', 'series'].includes(parts[0])) appReady();
  switch (parts[0]) {
    case undefined:
      return renderHome(view);
    case 'movies':
      return renderHome(view, { type: 'movie' });
    case 'series':
      return renderHome(view, { type: 'series' });
    case 'tv':
      return renderTv(view, query);
    case 'company':
      return renderCompany(view, parts[1], parts[2], query);
    case 'catalog':
      return renderCatalog(view, decodeURIComponent(parts[1] || ''));
    case 'detail':
      return renderDetail(view, parts[1], decodeURIComponent(parts.slice(2).join('/')), query);
    case 'search':
      return renderSearch(view, query);
    case 'library':
      return renderLibrary(view);
    case 'settings':
      return renderSettings(view, parts[1]);
    case 'person':
      return renderPerson(view, parts[1]);
    default:
      return renderHome(view);
  }
}

window.addEventListener('hashchange', route);

// Les changements d'apparence s'appliquent en direct ; on ne recharge la page que si c'est utile.
onChange((what) => {
  applyTheme();
  const page = document.body.dataset.page;
  if (what === 'all' || what === 'profiles') drawProfileButton();
  if (what === 'all') return route();
  if (page === 'settings') {
    if (['settings:tvTab', 'settings:navOrder', 'catalogs', 'addons'].includes(what)) renderNav();
    if (['settings:nav', 'settings:font', 'settings:theme', 'settings:navLabels', 'settings:tvTab', 'settings:navOrder'].includes(what)) setTimeout(() => placePill(activeLink(), true), 60);
    return;
  }
  if (['addons', 'catalogs', 'all', 'settings:cardStyle', 'settings:hero', 'settings:cardSize', 'settings:showMore'].includes(what) && page !== 'detail') route();
});

// --- Navigation au clavier / télécommande (flèches) ---
function focusables() {
  // Dans une surcouche (lecteur, bande-annonce, sources), la navigation reste à l'intérieur
  const scope = document.querySelector('.profile-picker') || document.querySelector('.player') || document.querySelector('.modal') || document.querySelector('.sources') || document;
  return [...scope.querySelectorAll('[data-focus], .player button, .modal button')].filter((el) => {
    if (el.disabled || el.closest('[hidden]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

function moveFocus(dir) {
  const cur = document.activeElement;
  const items = focusables();
  if (!cur || cur === document.body || !items.includes(cur)) {
    (items.find((el) => el.closest('#view')) || items[0])?.focus();
    return;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2;
    const by = b.top + b.height / 2;
    const dx = bx - ax;
    const dy = by - ay;
    let main;
    let cross;
    if (dir === 'right') { if (b.left < a.right - 4) continue; main = dx; cross = dy; }
    else if (dir === 'left') { if (b.right > a.left + 4) continue; main = -dx; cross = dy; }
    else if (dir === 'down') { if (b.top < a.bottom - 4) continue; main = dy; cross = dx; }
    else { if (b.bottom > a.top + 4) continue; main = -dy; cross = dx; }
    const score = main + Math.abs(cross) * 2.5;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) {
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: state.settings.animations ? 'smooth' : 'auto' });
    if (best.closest('.row') && dir !== 'left' && dir !== 'right') {
      const rowEl = best.closest('.row');
      if (rowEl.closest('.mode-backdrop')) {
        // Mode TV : la rangée sélectionnée se cale en haut de la zone des rangées
        rowEl.scrollIntoView({ block: 'start', inline: 'nearest', behavior: state.settings.animations ? 'smooth' : 'auto' });
      } else {
        const r = rowEl.getBoundingClientRect();
        if (r.top < 80 || r.bottom > innerHeight) window.scrollBy({ top: r.top - innerHeight * 0.35, behavior: 'smooth' });
      }
    }
  }
}

// --- Plein écran : touche F (ou F11), bouton X de la manette, double-clic sur le header ---
export async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch (e) {
    // Chrome n'accepte le plein écran qu'après une action clavier/souris
    import('./ui.js').then(({ toast }) => toast('Appuie sur F (ou F11) au clavier pour passer en plein écran'));
  }
}

// --- Manette (API Gamepad) : croix / stick = flèches, A = valider, B = retour ---
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const padState = {};
let padLoop = null;

function key(k) {
  const target = document.activeElement || document.body;
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
}

function padAction(name) {
  switch (name) {
    case 'UP': return moveFocusFromPad('up');
    case 'DOWN': return moveFocusFromPad('down');
    case 'LEFT': return moveFocusFromPad('left');
    case 'RIGHT': return moveFocusFromPad('right');
    case 'A': {
      const el = document.activeElement;
      const pv = document.querySelector('.player video');
      if (pv && (!el || !el.closest('.player-top, .player-error'))) return pv.paused ? pv.play() : pv.pause();
      if (el && el !== document.body) el.click();
      else moveFocus('down');
      return;
    }
    case 'B': {
      if (document.querySelector('.player')) {
        if (document.fullscreenElement) return document.exitFullscreen();
        return key('Escape');
      }
      return key('Backspace');
    }
    case 'Y': return key('m');
    case 'X': return toggleFullscreen();
    case 'START': return (location.hash = '#/search');
    case 'BACK': return (location.hash = '#/settings');
  }
}

function moveFocusFromPad(dir) {
  const a = document.activeElement;
  // Curseurs et listes des réglages : gauche / droite changent la valeur
  if (a && (dir === 'left' || dir === 'right')) {
    const d = dir === 'right' ? 1 : -1;
    if (a.tagName === 'INPUT' && a.type === 'range') {
      const step = Number(a.step) || 1;
      a.value = Math.min(Number(a.max), Math.max(Number(a.min), Number(a.value) + d * step));
      a.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (a.tagName === 'SELECT') {
      a.selectedIndex = Math.min(a.options.length - 1, Math.max(0, a.selectedIndex + d));
      a.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
  }
  const v = document.querySelector('.player video');
  if (v && document.activeElement && !document.activeElement.closest('.player-top')) {
    if (dir === 'left') v.currentTime -= 10;
    else if (dir === 'right') v.currentTime += 10;
    else moveFocus(dir);
    return;
  }
  moveFocus(dir);
}

function pollPads(t) {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  if (!pads.length) { padLoop = null; return; }
  document.body.classList.add('gamepad');
  for (const gp of pads) {
    const pressed = (i) => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    const inputs = {
      UP: pressed(PAD.UP) || ay < -0.6,
      DOWN: pressed(PAD.DOWN) || ay > 0.6,
      LEFT: pressed(PAD.LEFT) || ax < -0.6,
      RIGHT: pressed(PAD.RIGHT) || ax > 0.6,
      A: pressed(PAD.A), B: pressed(PAD.B), X: pressed(PAD.X), Y: pressed(PAD.Y), START: pressed(PAD.START), BACK: pressed(PAD.BACK),
    };
    for (const [name, down] of Object.entries(inputs)) {
      const id = gp.index + name;
      const st = padState[id] || (padState[id] = { down: false, next: 0 });
      if (down && !st.down) {
        st.down = true;
        st.next = t + 380; // répétition après un appui long
        unlockSound();
        padAction(name);
      } else if (down && st.down && ['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(name) && t >= st.next) {
        st.next = t + 110;
        padAction(name);
      } else if (!down) st.down = false;
    }
  }
  padLoop = requestAnimationFrame(pollPads);
}

window.addEventListener('gamepadconnected', (e) => {
  document.body.classList.add('gamepad');
  if (!padLoop) padLoop = requestAnimationFrame(pollPads);
  import('./ui.js').then(({ toast }) => toast('Manette connectée 🎮 — A : valider · B : retour · X : plein écran · Y : son'));
});

document.addEventListener('keydown', (e) => {
  if (document.querySelector('.player') && !e.target.closest('.player')) return;
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' && !['checkbox', 'range', 'radio'].includes(e.target.type) || tag === 'textarea' || tag === 'select';
  const map = { ArrowRight: 'right', ArrowLeft: 'left', ArrowDown: 'down', ArrowUp: 'up' };
  if (map[e.key] && !(typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) && !(tag === 'input' && e.target.type === 'range' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
    if (tag === 'select' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
    e.preventDefault();
    moveFocus(map[e.key]);
  } else if ((e.key === 'Backspace' && !typing) || e.key === 'BrowserBack') {
    if (document.querySelector('.modal')) return;
    const panel = document.querySelector('.detail.streams-open');
    if (panel) { panel.classList.remove('streams-open'); e.preventDefault(); return; }
    e.preventDefault();
    history.back();
  } else if ((e.key === 'f' || e.key === 'F') && !typing && !document.querySelector('.player')) {
    e.preventDefault();
    toggleFullscreen();
  } else if (e.key === 'Escape') {
    const panel = document.querySelector('.detail.streams-open');
    if (panel) panel.classList.remove('streams-open');
    closePreview();
  }
});

// --- Premier lancement : installe Cinemeta ---
async function firstRun() {
  if (!state.firstRun) return;
  state.firstRun = false;
  for (const url of DEFAULT_ADDONS) {
    try {
      const manifest = await fetchManifest(url);
      state.addons.push({ url: normalizeManifestUrl(url), manifest, enabled: true });
    } catch (e) {
      console.warn('default addon', e);
    }
  }
  emit('addons');
}

// Rafraîchit discrètement les manifests (nouveaux catalogues, versions)
async function refreshManifests() {
  let changed = false;
  await Promise.all(
    state.addons.map(async (a) => {
      try {
        const m = await fetchManifest(a.url);
        if (m && m.id && m.version !== a.manifest.version) {
          a.manifest = m;
          changed = true;
        }
      } catch (e) {
        /* hors ligne ou addon mort : on garde l'ancien manifest */
      }
    })
  );
  if (changed) emit('addons');
}

document.documentElement.style.setProperty('--grain', `url(${grainUrl()})`);
document.body.prepend(ambience());
// Grain par-dessus tout (uniforme : pas de coupure entre l'en-tête et les rangées)
document.body.append(h('div', { class: 'grain-top', 'aria-hidden': 'true' }));
applyTheme();
const introDone = playIntro();
renderNav();
if (state.firstRun) {
  view.append(loader('Préparation', 'center'));
  firstRun();
} else {
  route();
  setTimeout(refreshManifests, 4000);
  if (listProfiles().length > 1 && state.settings.askProfile && !sessionStorage.getItem('moire-profile')) {
    sessionStorage.setItem('moire-profile', '1');
    introDone.then(() => profilePicker());
  }
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('sw', e));
}
