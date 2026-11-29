// Identité MOIRE : cercle de moirage animé (monochrome, couleur du texte) + lettres qui se déroulent
// depuis le cercle avec une trame moirée, intro avec fuites de lumière et grain.
import { state, THEMES } from './store.js';

const NAME = 'MOIRE';
const NS = 'http://www.w3.org/2000/svg';
let uid = 0;

export function brandMark(cls = 'brand-mark') {
  const id = 'mc' + ++uid;
  const wrap = document.createElement('span');
  wrap.className = cls + ' moire-mark';
  wrap.innerHTML = `<svg viewBox="0 0 140 140" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="70" cy="70" r="62"/></clipPath></defs>
<circle class="mm-bg" cx="70" cy="70" r="64"/><g clip-path="url(#${id})" fill="none" stroke="currentColor" stroke-width="2"><g class="mm-a" opacity=".9"></g><g class="mm-b" opacity=".9"></g></g>
<circle cx="70" cy="70" r="62" fill="none" stroke="currentColor" stroke-width="4"/></svg>`;
  wrap.querySelectorAll('.mm-a, .mm-b').forEach((g) => {
    for (let r = 3; r <= 90; r += 5.2) {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', 70);
      c.setAttribute('cy', 70);
      c.setAttribute('r', r);
      g.appendChild(c);
    }
  });
  return wrap;
}

// Lettres qui sortent une à une de derrière la précédente (la première de derrière le cercle)
export function brandWord(cls = 'brand-text', delay = 0.3, { grow = false } = {}) {
  const w = document.createElement('span');
  w.className = cls + ' moire-word';
  w.setAttribute('aria-label', 'Moire');
  const inner = document.createElement('span');
  inner.className = 'mw-inner';
  w.append(inner);
  const letters = [...NAME].map((ch, i) => {
    const s = document.createElement('span');
    s.className = 'mw-l';
    s.textContent = ch;
    s.style.zIndex = String(10 - i);
    inner.append(s);
    return s;
  });
  const reduced = !state.settings.animations || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    letters.forEach((s) => s.classList.add('done'));
    return w;
  }
  const STEP = 0.34;
  const DUR = 1.15;
  requestAnimationFrame(() => {
    // Intro : le mot part d'une largeur nulle -> le logo est d'abord centré, puis glisse à gauche
    if (grow) {
      const full = inner.getBoundingClientRect().width;
      w.style.width = '0px';
      w.style.transition = `width ${(letters.length - 1) * STEP + DUR}s cubic-bezier(.45, 0, .2, 1) ${delay}s`;
      requestAnimationFrame(() => (w.style.width = full + 'px'));
    }
    letters.forEach((s, i) => {
      s.style.setProperty('--from', -(s.offsetWidth + (i === 0 ? 14 : 0)) + 'px');
      setTimeout(() => {
        s.classList.add('run');
        s.addEventListener('animationend', (e) => {
          if (e.animationName === 'mwUnroll') {
            s.classList.remove('run');
            s.classList.add('settle');
            setTimeout(() => {
              s.classList.remove('settle');
              s.classList.add('done');
            }, 380);
          }
        });
      }, (delay + i * STEP) * 1000);
    });
  });
  return w;
}

// L'appli signale quand les premières rangées sont chargées : l'intro attend ce signal pour s'effacer
let readyResolve;
const readyP = new Promise((r) => (readyResolve = r));
export function appReady() { readyResolve(); }

export function playIntro() {
  if (!state.settings.intro || sessionStorage.getItem('moire-intro') || !(THEMES[state.settings.theme] || {}).techno) return Promise.resolve();
  sessionStorage.setItem('moire-intro', '1');
  return new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.className = 'intro';
    ov.innerHTML = `<i class="amb-leak al1"></i><i class="amb-leak al2"></i><i class="amb-leak al3"></i><i class="amb-grain"></i>
<div class="intro-cap intro-tl">Original<br>wordmark</div><div class="intro-cap intro-tc">Mono_<br>shape</div><div class="intro-cap intro-tr">_Cinéma</div>
<div class="intro-cap intro-bl">/// Moire</div><div class="intro-cap intro-br">+ streaming</div>`;
    const box = document.createElement('div');
    box.className = 'intro-box';
    box.append(brandMark('intro-mark'), brandWord('intro-word', 0.95, { grow: true }));
    ov.append(box);
    document.body.append(ov);
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      ov.classList.add('out');
      setTimeout(() => ov.remove(), 650);
      removeEventListener('keydown', end, true);
      removeEventListener('pointerdown', end, true);
      resolve();
    };
    addEventListener('keydown', end, true);
    addEventListener('pointerdown', end, true);
    // au moins le temps de l'animation (3,4 s), puis on attend que les menus soient chargés (9 s maximum)
    const minT = new Promise((r) => setTimeout(r, 3400));
    minT.then(() => {
      if (!done) {
        const cap = document.createElement('div');
        cap.className = 'intro-wait';
        cap.textContent = 'Chargement des catalogues…';
        setTimeout(() => !done && ov.append(cap), 700);
      }
    });
    Promise.race([Promise.all([minT, readyP]), new Promise((r) => setTimeout(r, 9000))]).then(end);
  });
}

// Ambiance de fond (fuites de lumière + grain), pour le thème Moire
export function ambience() {
  const a = document.createElement('div');
  a.className = 'ambience';
  a.setAttribute('aria-hidden', 'true');
  a.innerHTML = '<i class="amb-leak al1"></i><i class="amb-leak al2"></i><i class="amb-leak al3"></i><i class="amb-grain"></i>';
  return a;
}

// Texture de grain générée une fois (pas de fichier image)
export function grainUrl() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 160;
  const x = cv.getContext('2d');
  const d = x.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.random() * 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  return cv.toDataURL();
}

// Écran / bloc d'attente : le logo moiré qui « respire »
export function loader(text = '', cls = '') {
  const el = document.createElement('div');
  el.className = 'moire-loader ' + cls;
  el.append(brandMark('ml-mark'));
  if (text) {
    const t = document.createElement('span');
    t.className = 'ml-text';
    t.textContent = text;
    el.append(t);
  }
  return el;
}
