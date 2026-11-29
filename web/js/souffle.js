// « Souffle » : le menu des thèmes Moire. Pas de panneau ni de contour : des anneaux de moiré qui
// naissent de l'endroit touché (ou de l'icône visée), du bruit blanc animé, et des icônes qui ondulent
// à travers la trame — sauf l'icône visée, qui se stabilise.
const NS = 'http://www.w3.org/2000/svg';
const drift = (t0, a, b) => {
  const t = t0 / 2; // évolution lente et non périodique : aucun aller-retour visible
  return 1 + 0.22 * Math.sin(t / a) + 0.12 * Math.sin(t / b + 1.3) + 0.06 * Math.sin(t / (a * 0.37) + 2.1);
};

let filters = null;
function ensureFilters() {
  if (filters) return filters;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  const noise = (id, s, seed) => `<filter id="${id}" x="-20%" y="-30%" width="140%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".03 .03" numOctaves="2" seed="${seed}"/><feDisplacementMap in="SourceGraphic" scale="${s}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  svg.innerHTML = noise('sf-rings', 8, 7) + noise('sf-icons', 4, 3);
  document.body.append(svg);
  filters = { rings: svg.querySelector('#sf-rings'), icons: svg.querySelector('#sf-icons') };
  return filters;
}

// Onde de moiré partant d'un point de l'écran (utilisée aussi hors du menu)
export function moireWave(x, y, { size = 460, parent = document.body, fixed = true } = {}) {
  if (document.body.classList.contains('no-anim')) return;
  const el = document.createElement('div');
  el.className = 'mw-wave';
  el.style.cssText = `${fixed ? 'position:fixed;' : ''}left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
  parent.append(el);
  setTimeout(() => el.remove(), 2600);
}

export function initSouffle(nav, links) {
  const f = ensureFilters();
  const layer = document.createElement('div');
  layer.className = 'souffle';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<div class="sf-veil"></div><div class="sf-static sf-floor"></div><div class="sf-static sf-hot"></div><div class="sf-rings sf-far"></div><div class="sf-rings sf-near"></div><div class="sf-waves"></div>';
  nav.prepend(layer);
  const floor = layer.querySelector('.sf-floor');
  const hot = layer.querySelector('.sf-hot');
  const wavebox = layer.querySelector('.sf-waves');

  let fingerDown = false;
  let fX = 0;
  let fY = 0;
  let rx = 0;
  let ry = 0;
  let rvx = 0;
  let rvy = 0;
  let press = 0;
  let kick = 0;
  let kickV = 0;
  let flow = 0;
  let last = performance.now();
  let frameN = 0;
  let stable = null;
  let hovered = null;
  let started = false;
  const waves = [];

  const on = () => document.body.classList.contains('techno');
  const animated = () => !document.body.classList.contains('no-anim');
  const local = (cx, cy) => {
    const r = layer.getBoundingClientRect();
    return [cx - r.left, cy - r.top];
  };
  const centerOf = (el) => {
    const r = el.getBoundingClientRect();
    return local(r.left + r.width / 2, r.top + r.height / 2);
  };
  let lastSpawn = 0;
  const spawn = (x, y) => {
    if (!animated() || performance.now() - lastSpawn < 140) return;
    lastSpawn = performance.now();
    const el = document.createElement('div');
    el.className = 'sf-rings sf-wave';
    el.style.setProperty('--wx', x.toFixed(1) + 'px');
    el.style.setProperty('--wy', y.toFixed(1) + 'px');
    wavebox.append(el);
    waves.push({ el, t0: performance.now() });
    if (waves.length > 5) waves.shift().el.remove();
  };

  // Icône visée : glissé au doigt, survol, sélection clavier/manette, sinon la page active
  const target = () =>
    links.querySelector('.nav-link.drag-over') ||
    (links.contains(document.activeElement) && document.activeElement.classList.contains('nav-link') && document.activeElement.matches(':focus-visible') ? document.activeElement : null) ||
    hovered ||
    links.querySelector('.nav-link.active');

  function setStable(el, fromKeyboard) {
    if (el === stable) return;
    if (stable) stable.classList.remove('stable');
    stable = el;
    if (!el) return;
    el.classList.add('stable');
    if (fingerDown) spawn(fX, fY);
    else if (fromKeyboard) spawn(...centerOf(el));
  }

  links.addEventListener('pointerdown', (e) => {
    if (!on()) return;
    fingerDown = true;
    [fX, fY] = local(e.clientX, e.clientY);
    spawn(fX, fY);
    kickV += 3;
  });
  links.addEventListener('pointermove', (e) => {
    if (fingerDown) [fX, fY] = local(e.clientX, e.clientY);
  });
  const up = () => {
    if (fingerDown) kickV += 3;
    fingerDown = false;
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  links.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') hovered = e.target.closest('.nav-link'); });
  links.addEventListener('mouseleave', () => (hovered = null));
  links.addEventListener('focusin', () => on() && setStable(target(), true));

  function frame(now) {
    requestAnimationFrame(frame);
    if (!on() || document.hidden) return;
    const dt = Math.min(32, now - last) / 1000;
    last = now;
    frameN++;
    const t = now / 1000;
    setStable(target(), false);
    if (!stable) return;
    // origine des anneaux : sous le doigt pendant l'appui, retour souple sur l'icône visée
    const [sx, sy] = centerOf(stable);
    const gx = fingerDown ? fX : sx;
    const gy = fingerDown ? fY : sy;
    if (!started) { rx = gx; ry = gy; started = true; }
    const kr = fingerDown ? 900 : 120;
    const cr = fingerDown ? 60 : 22;
    rvx += (kr * (gx - rx) - cr * rvx) * dt; rx += rvx * dt;
    rvy += (kr * (gy - ry) - cr * rvy) * dt; ry += rvy * dt;
    const dragging = links.classList.contains('dragging');
    press += ((dragging ? 1 : fingerDown ? 0.35 : 0) - press) * Math.min(1, dt * 10);
    kickV += (-160 * kick - 9 * kickV) * dt; kick += kickV * dt;
    const motion = Math.min(1, Math.hypot(rvx, rvy) / 900);
    if (animated()) flow += dt * 3.2 * (1 + press * 1.2 + motion * 1.5 + Math.abs(kick) * 5);
    const st = layer.style;
    st.setProperty('--rx', rx.toFixed(1) + 'px');
    st.setProperty('--ry', ry.toFixed(1) + 'px');
    st.setProperty('--press', press.toFixed(3));
    st.setProperty('--r', (4 + (flow % 4)).toFixed(2) + 'px');
    st.setProperty('--r2', (4.4 + ((flow * 0.83) % 4.4)).toFixed(2) + 'px');
    st.setProperty('--r3', (4.8 + ((flow * 0.67) % 4.8)).toFixed(2) + 'px');
    st.setProperty('--ox', (10 + Math.sin(t / 11) * 3).toFixed(1) + 'px');
    st.setProperty('--oy', (Math.cos(t / 9) * 3).toFixed(1) + 'px');
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      const p = Math.min(1, (now - w.t0) / 2400);
      const e = 1 - Math.pow(1 - p, 2.2);
      w.el.style.setProperty('--wr', (8 + e * 280).toFixed(1) + 'px');
      w.el.style.setProperty('--wo', ((1 - p) * Math.min(1, p * 8)).toFixed(3));
      if (p >= 1) { w.el.remove(); waves.splice(i, 1); }
    }
    if (!animated()) return;
    // bruit blanc : grain du bas lent, grain autour de l'icône plus vif
    if (frameN % 9 === 0) floor.style.backgroundPosition = `${(Math.random() * 160) | 0}px ${(Math.random() * 160) | 0}px`;
    if (frameN % 3 === 0) hot.style.backgroundPosition = `${(Math.random() * 120) | 0}px ${(Math.random() * 120) | 0}px`;
    if (frameN % 2 === 0) {
      const fx = (0.03 * drift(t, 5.3, 2.9)).toFixed(4);
      const fy = (0.03 * drift(t, 4.1, 3.7)).toFixed(4);
      f.rings.firstChild.setAttribute('baseFrequency', `${fx} ${fy}`);
      f.icons.firstChild.setAttribute('baseFrequency', `${(+fy * 1.3).toFixed(4)} ${fx}`);
      f.rings.lastChild.setAttribute('scale', (8 + motion * 10 + press * 6 + Math.abs(kick) * 30).toFixed(1));
      f.icons.lastChild.setAttribute('scale', (4 + motion * 3 + press * 1.5 + Math.abs(kick) * 10).toFixed(1));
    }
  }
  requestAnimationFrame(frame);
  return { spawn: (cx, cy) => spawn(...local(cx, cy)) };
}
