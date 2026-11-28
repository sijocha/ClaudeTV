// Point d'entrée : thème, menu, routeur, navigation clavier, PWA.
import { state, onChange, emit, THEMES, FONTS, DEFAULT_ADDONS } from './store.js';
import { fetchManifest, normalizeManifestUrl } from './stremio.js';
import { h, icon, closePreview, unlockSound } from './ui.js';
import { renderHome, renderCatalog } from './views/home.js';
import { renderDetail } from './views/detail.js';
import { renderSearch, renderLibrary } from './views/search.js';
import { renderSettings } from './views/settings.js';

const view = document.getElementById('view');
const nav = document.getElementById('nav');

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
  r.setProperty('--accent', s.accent || t.accent);
  r.setProperty('--radius', s.radius + 'px');
  r.setProperty('--font', (FONTS[s.font] || FONTS.modern).css);
  r.setProperty('--title-font', (FONTS[s.titleFont] || FONTS.modern).css);
  r.setProperty('--card-w', CARD_W[s.cardSize] + 'px');
  document.body.dataset.nav = s.nav;
  document.body.classList.toggle('light', s.theme === 'light' || !!t.light);
  document.body.classList.toggle('flat', !!t.flat);
  document.body.classList.toggle('no-anim', !s.animations);
  document.body.classList.toggle('no-blur', !s.blur);
  document.querySelector('meta[name=theme-color]').setAttribute('content', t.bg);
}

// --- Menu ---
const LINKS = [
  ['/', 'Accueil', 'home'],
  ['/movies', 'Films', 'movie'],
  ['/series', 'Séries', 'tv'],
  ['/search', 'Recherche', 'search'],
  ['/library', 'Ma liste', 'list'],
  ['/settings', 'Réglages', 'gear'],
];

function renderNav() {
  const path = currentPath();
  nav.replaceChildren(
    h('a', { class: 'brand', href: '#/', tabindex: '-1' }, h('img', { class: 'brand-mark', src: 'icons/icon.svg', alt: '' }), h('span', { class: 'brand-text' }, 'Claude', h('b', {}, 'Flix'))),
    h('div', { class: 'nav-links' },
      LINKS.map(([href, label, ic]) => {
        const active = href === '/' ? path === '/' : path.startsWith(href);
        return h('a', { class: 'nav-link' + (active ? ' active' : ''), href: '#' + href, 'data-focus': '1' }, icon(ic), h('span', {}, label));
      })
    )
  );
}

window.addEventListener('scroll', () => document.body.classList.toggle('scrolled', window.scrollY > 30), { passive: true });

// --- Routeur ---
function currentPath() {
  return (location.hash.slice(1) || '/').split('?')[0];
}

let lastRoute = '';
function route() {
  closePreview();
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

  switch (parts[0]) {
    case undefined:
      return renderHome(view);
    case 'movies':
      return renderHome(view, { type: 'movie' });
    case 'series':
      return renderHome(view, { type: 'series' });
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
    default:
      return renderHome(view);
  }
}

window.addEventListener('hashchange', route);

// Les changements d'apparence s'appliquent en direct ; on ne recharge la page que si c'est utile.
onChange((what) => {
  applyTheme();
  const page = document.body.dataset.page;
  if (page === 'settings') {
    if (what === 'settings:nav') renderNav();
    return;
  }
  if (['addons', 'catalogs', 'all', 'settings:cardStyle', 'settings:hero', 'settings:cardSize', 'settings:showMore'].includes(what) && page !== 'detail') route();
});

// --- Navigation au clavier / télécommande (flèches) ---
function focusables() {
  return [...document.querySelectorAll('[data-focus], .player button, .modal button')].filter((el) => {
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

applyTheme();
renderNav();
if (state.firstRun) {
  view.append(h('div', { class: 'loader center' }, 'Préparation de ClaudeFlix…'));
  firstRun();
} else {
  route();
  setTimeout(refreshManifests, 4000);
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('sw', e));
}
