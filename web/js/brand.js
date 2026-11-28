// Logo ClaudeFlix animé (SVG en ligne) + intro de démarrage qui écrit le nom.
import { state } from './store.js';

let uid = 0;
export function brandMark(cls = 'brand-mark') {
  const id = 'cfg' + ++uid;
  const wrap = document.createElement('span');
  wrap.className = cls + ' brand-anim';
  wrap.innerHTML = `
<svg viewBox="0 0 512 512" aria-hidden="true">
  <defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4a06b"/><stop offset=".5" stop-color="#e5532f"/><stop offset="1" stop-color="#c8102e"/>
    </linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="${id}c"><rect x="96" y="214" width="320" height="214" rx="30"/></clipPath>
  </defs>
  <rect class="bm-bg" width="512" height="512" rx="112" fill="#0d0a0b"/>
  <g class="bm-clap">
    <rect x="84" y="118" width="350" height="62" rx="14" fill="url(#${id})" transform="rotate(-14 96 196)"/>
    <path transform="rotate(-14 96 196)" d="M128 118h40l-32 62H96zM208 118h40l-32 62h-40zM288 118h40l-32 62h-40zM368 118h40l-32 62h-40z" fill="#0d0a0b"/>
  </g>
  <rect class="bm-body" x="96" y="214" width="320" height="214" rx="30" fill="none" stroke="url(#${id})" stroke-width="26"/>
  <g clip-path="url(#${id}c)"><rect class="bm-shine" x="-200" y="200" width="140" height="260" fill="url(#${id}s)" transform="skewX(-18)"/></g>
  <path class="bm-play" d="M236 270c0-9 10-15 18-10l78 48c7 5 7 15 0 20l-78 48c-8 5-18-1-18-10z" fill="url(#${id})"/>
</svg>`;
  return wrap;
}

// Intro : le logo apparaît, puis « CLAUDEFLIX » s'écrit lettre par lettre. Toute touche / clic la passe.
export function playIntro() {
  if (!state.settings.intro || sessionStorage.getItem('cf-intro')) return Promise.resolve();
  sessionStorage.setItem('cf-intro', '1');
  return new Promise((resolve) => {
    const word = 'CLAUDEFLIX';
    const text = document.createElement('div');
    text.className = 'intro-word';
    [...word].forEach((c, i) => {
      const s = document.createElement('span');
      s.textContent = c;
      if (i >= 6) s.className = 'flix';
      s.style.animationDelay = 0.55 + i * 0.07 + 's';
      text.append(s);
    });
    const caret = document.createElement('i');
    caret.className = 'intro-caret';
    caret.style.animationDelay = '0.5s';
    text.append(caret);
    const ov = document.createElement('div');
    ov.className = 'intro';
    const box = document.createElement('div');
    box.className = 'intro-box';
    box.append(brandMark('intro-mark'), text);
    ov.append(box);
    document.body.append(ov);
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      ov.classList.add('out');
      setTimeout(() => ov.remove(), 600);
      removeEventListener('keydown', end, true);
      removeEventListener('pointerdown', end, true);
      resolve();
    };
    addEventListener('keydown', end, true);
    addEventListener('pointerdown', end, true);
    setTimeout(end, 2600);
  });
}
