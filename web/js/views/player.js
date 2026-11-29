// Lecteur façon Nuvio : écran de démarrage, commandes tactiles (±10 s, verrou, piste audio, sous-titres,
// vitesse, format), moteur « navigateur » ou conversion par le serveur Stremio, et ouverture dans un lecteur externe.
import { state, enabledAddons, saveProgress, setSetting } from '../store.js';
import { fetchSubtitles, backdropOf, logoOf } from '../stremio.js';
import { h, icon, toast, closeOnBack, sheet, isMobile } from '../ui.js';
import { loader } from '../brand.js';
import { serverAvailable, transcodeUrl, attachHls, proxyUrl, isHls } from '../server.js';

const LANGS = { fre: 'Français', fra: 'Français', fr: 'Français', eng: 'Anglais', en: 'Anglais', spa: 'Espagnol', ger: 'Allemand', ita: 'Italien', por: 'Portugais', ara: 'Arabe', jpn: 'Japonais' };

function srtToVtt(text) {
  const body = text
    .replace(/\r+/g, '')
    .replace(/^﻿/, '')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return 'WEBVTT\n\n' + body.replace(/^WEBVTT.*\n+/, '');
}

function m3u(url, title) {
  const blob = new Blob([`#EXTM3U\n#EXTINF:-1,${title}\n${url}\n`], { type: 'audio/x-mpegurl' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `${title.replace(/[^\w\- ]+/g, '').slice(0, 60) || 'video'}.m3u` });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

// --- Lecteurs externes ---
export const EXTERNAL_APPS = [
  { value: 'ask', label: 'Demander à chaque fois', sub: 'Android propose les lecteurs installés', pkg: null },
  { value: 'vlc', label: 'VLC', sub: 'Lit presque tout : HEVC, DTS, TrueHD, MKV', pkg: 'org.videolan.vlc' },
  { value: 'mpv', label: 'mpv', sub: 'Moteur libmpv', pkg: 'is.xyz.mpv' },
  { value: 'just', label: 'Just Player', sub: 'ExoPlayer, léger', pkg: 'com.brouken.player' },
  { value: 'mx', label: 'MX Player', pkg: 'com.mxtech.videoplayer.ad' },
];
const isAndroid = () => /Android/i.test(navigator.userAgent);
const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);

export function openExternal(url, title, app = state.settings.externalApp || 'ask') {
  if (isAndroid()) {
    const a = EXTERNAL_APPS.find((x) => x.value === app) || EXTERNAL_APPS[0];
    const m = /^(\w+):\/\/(.*)$/.exec(url);
    if (!m) return toast('Lien non compatible avec un lecteur externe');
    const intent = `intent://${m[2]}#Intent;scheme=${m[1]};type=video/*;${a.pkg ? `package=${a.pkg};` : ''}S.title=${encodeURIComponent(title)};end`;
    location.href = intent;
    return;
  }
  if (isIOS()) {
    location.href = `vlc-x-callback://x-callback-url/stream?url=${encodeURIComponent(url)}`;
    return;
  }
  m3u(url, title); // ordinateur : un .m3u que VLC ou mpv ouvre d'un double-clic
  toast('Fichier .m3u téléchargé : ouvre-le avec VLC ou mpv');
}

function fmt(s) {
  if (!isFinite(s) || s < 0) s = 0;
  s = Math.floor(s);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return (hh ? hh + ':' : '') + String(mm).padStart(hh ? 2 : 1, '0') + ':' + String(ss).padStart(2, '0');
}

const SVG = (d, extra = '') => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon pl-ico');
  s.innerHTML = `<path d="${d}"/>${extra}`;
  return s;
};
const ICO = {
  back10: () => SVG('M12 4.5a8 8 0 1 1-8 8M12 1.8L9.2 4.5 12 7.2', '<text x="12.4" y="15.6" text-anchor="middle" font-size="6.2" font-weight="800" fill="currentColor" stroke="none" font-family="system-ui">10</text>'),
  fwd10: () => SVG('M12 4.5a8 8 0 1 0 8 8M12 1.8l2.8 2.7L12 7.2', '<text x="11.6" y="15.6" text-anchor="middle" font-size="6.2" font-weight="800" fill="currentColor" stroke="none" font-family="system-ui">10</text>'),
  play: () => SVG('M7 4.5v15l12.5-7.5z'),
  pause: () => SVG('M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z'),
  cc: () => SVG('M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zM10.5 10.2A2.3 2.3 0 106.8 12a2.3 2.3 0 003.7 1.8M17.2 10.2A2.3 2.3 0 1013.5 12a2.3 2.3 0 003.7 1.8'),
  audio: () => SVG('M7 3h10a1 1 0 011 1v16a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1zM12 7.5v.1M12 12a3 3 0 100 6 3 3 0 000-6z'),
  engine: () => SVG('M7 18a4 4 0 01-.6-8 5.5 5.5 0 0110.6-1.2A4.2 4.2 0 0117.5 18z'),
  speed: () => SVG('M4.5 17a8 8 0 1115 0M12 13l4-4.5M12 13.2v.1'),
  aspect: () => SVG('M4 4h5M4 4v5M20 4h-5M20 4v5M4 20h5M4 20v-5M20 20h-5M20 20v-5'),
  next: () => SVG('M6 5l9 7-9 7zM18 5v14'),
  swap: () => SVG('M4 8h14l-3-3M20 16H6l3 3'),
  lock: () => SVG('M7 11V8a5 5 0 0110 0v3M5.5 11h13v9.5h-13zM12 15v2'),
  unlock: () => SVG('M7 11V8a5 5 0 019.6-2M5.5 11h13v9.5h-13zM12 15v2'),
  back: () => SVG('M20 12H5M11 5l-7 7 7 7'),
  full: () => SVG('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
  ext: () => SVG('M14 4h6v6M20 4l-9 9M18 14v6H4V6h6'),
};

/**
 * @param next  { label, play() } pour l'épisode suivant (séries), facultatif
 * @param onSwitch  rouvre la liste des sources
 */
export function openPlayer({ meta, video, videoId, stream, addonName, next, onSwitch }) {
  const title = meta.name + (video ? ` — S${video.season}E${video.episode}` : '');
  const sub = video ? (video.name || video.title || `Épisode ${video.episode}`) : String(meta.releaseInfo || meta.year || '').slice(0, 4);
  const url = stream.url;
  const s = state.settings;

  // Lecteur externe choisi dans les réglages : on ne lance pas le lecteur intégré
  if (s.playerMode === 'external') {
    openExternal(url, title);
    return;
  }

  const v = h('video', { class: 'player-video', autoplay: true, playsinline: true, crossorigin: 'anonymous', preload: 'auto' });
  const fit = ['contain', 'cover', 'fill'];
  let fitIdx = Math.max(0, fit.indexOf(s.playerFit || 'contain'));
  v.style.objectFit = fit[fitIdx];

  // --- Écran de démarrage : affiche, logo, état ---
  const logo = logoOf(meta);
  const stateText = h('p', { class: 'pl-boot-text' }, 'Démarrage du flux…');
  const boot = h('div', { class: 'pl-boot' },
    h('div', { class: 'pl-boot-bg', style: { backgroundImage: `url("${backdropOf(meta) || ''}")` } }),
    h('div', { class: 'pl-boot-center' },
      logo ? h('img', { class: 'pl-boot-logo', src: logo, alt: meta.name, onerror: (e) => e.target.replaceWith(h('h2', {}, meta.name)) }) : h('h2', {}, meta.name),
      stateText));
  const setStatus = (t) => { stateText.textContent = t; };

  // --- Commandes ---
  const playBtn = h('button', { class: 'pl-btn pl-play', 'aria-label': 'Lecture / pause', 'data-focus': '1', onclick: () => (v.paused ? v.play() : v.pause()) }, ICO.pause());
  const drawPlay = () => playBtn.replaceChildren(v.paused ? ICO.play() : ICO.pause());
  const seekBy = (d) => { v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - 1, v.currentTime + d)); ping(d > 0 ? 'r' : 'l'); wake(); };
  const bar = h('div', { class: 'pl-bar' }, h('i', { class: 'pl-buf' }), h('i', { class: 'pl-fill' }), h('b', { class: 'pl-knob' }));
  const time = h('span', { class: 'pl-time' }, '0:00 / 0:00');
  const subBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Sous-titres', 'data-focus': '1', onclick: () => subsSheet() }, ICO.cc());
  const audioBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Piste audio', 'data-focus': '1', onclick: () => audioSheet() }, ICO.audio());
  const engineBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Moteur de lecture', 'data-focus': '1', onclick: () => engineSheet() }, ICO.engine());
  const speedBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Vitesse', 'data-focus': '1', onclick: () => speedSheet() }, ICO.speed());
  const aspectBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Format de l’image', 'data-focus': '1', onclick: () => {
    fitIdx = (fitIdx + 1) % fit.length;
    v.style.objectFit = fit[fitIdx];
    setSetting('playerFit', fit[fitIdx]);
    toast({ contain: 'Image entière', cover: 'Remplir l’écran (rogné)', fill: 'Étirer' }[fit[fitIdx]], 1400);
  } }, ICO.aspect());
  const fullBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Plein écran', 'data-focus': '1', onclick: () => toggleFull() }, ICO.full());
  const nextBtn = next ? h('button', { class: 'pl-btn sm pl-next', 'aria-label': 'Épisode suivant', 'data-focus': '1', onclick: () => close().then(() => next.play()) }, ICO.next(), h('span', {}, next.label)) : null;
  const lockBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Verrouiller l’écran', 'data-focus': '1', onclick: () => setLock(true) }, ICO.lock());
  const swapBtn = onSwitch ? h('button', { class: 'pl-btn sm', 'aria-label': 'Changer de source', 'data-focus': '1', onclick: () => close().then(onSwitch) }, ICO.swap()) : null;
  const backBtn = h('button', { class: 'pl-btn sm', 'aria-label': 'Retour', 'data-focus': '1', onclick: () => close() }, ICO.back());
  const unlockBtn = h('button', { class: 'pl-btn pl-unlock', 'aria-label': 'Déverrouiller', onclick: () => setLock(false) }, ICO.unlock(), h('span', {}, 'Toucher pour déverrouiller'));

  const ui = h('div', { class: 'pl-ui' },
    h('div', { class: 'pl-top' }, h('div', { class: 'pl-src muted' }, addonName + (stream.name ? ' · ' + stream.name.replace(/\n/g, ' ') : '')), h('div', { class: 'pl-top-actions' }, swapBtn, lockBtn, backBtn)),
    h('div', { class: 'pl-center' },
      h('button', { class: 'pl-btn', 'aria-label': 'Reculer de 10 secondes', 'data-focus': '1', onclick: () => seekBy(-10) }, ICO.back10()),
      playBtn,
      h('button', { class: 'pl-btn', 'aria-label': 'Avancer de 10 secondes', 'data-focus': '1', onclick: () => seekBy(10) }, ICO.fwd10())),
    h('div', { class: 'pl-bottom' },
      h('div', { class: 'pl-title' }, h('b', {}, meta.name), h('small', {}, video ? `S${video.season} · E${video.episode} · ${sub}` : sub)),
      bar,
      h('div', { class: 'pl-row' }, h('div', { class: 'pl-tools' }, subBtn, audioBtn, engineBtn, speedBtn, aspectBtn, isMobile() ? null : fullBtn, nextBtn), time)));
  const err = h('div', { class: 'player-error', hidden: true });
  const tapL = h('div', { class: 'pl-ping l' }, ICO.back10());
  const tapR = h('div', { class: 'pl-ping r' }, ICO.fwd10());
  const overlay = h('div', { class: 'player pl' }, v, tapL, tapR, ui, unlockBtn, boot, err);
  document.body.append(overlay);

  const close = closeOnBack(() => {
    if (hls) hls.destroy();
    persist();
    v.pause();
    v.removeAttribute('src');
    v.load();
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) { /* rien */ }
  });

  // Téléphone : plein écran + paysage dès le lancement (si le navigateur l'autorise)
  if (isMobile()) {
    (overlay.requestFullscreen ? overlay.requestFullscreen({ navigationUI: 'hide' }) : Promise.reject()).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
  }
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else overlay.requestFullscreen && overlay.requestFullscreen().catch(() => {});
  }

  // --- Affichage / masquage des commandes ---
  let hideTimer;
  let locked = false;
  function wake() {
    if (locked) return;
    overlay.classList.remove('idle');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => !v.paused && !overlay.querySelector('.sheet-wrap') && overlay.classList.add('idle'), 3500);
  }
  function setLock(on) {
    locked = on;
    overlay.classList.toggle('locked', on);
    if (on) { overlay.classList.add('idle'); toast('Écran verrouillé', 1200); } else wake();
  }
  overlay.addEventListener('mousemove', wake);
  // Toucher : afficher / masquer ; double toucher à gauche ou à droite : ±10 s
  let lastTap = 0;
  let lastSide = '';
  overlay.addEventListener('click', (e) => {
    if (locked || e.target.closest('button, .pl-bar, .player-error, .sheet-wrap')) return;
    const r = overlay.getBoundingClientRect();
    const side = e.clientX < r.left + r.width / 3 ? 'l' : e.clientX > r.right - r.width / 3 ? 'r' : 'c';
    const now = Date.now();
    if (now - lastTap < 300 && side === lastSide && side !== 'c') {
      seekBy(side === 'r' ? 10 : -10);
      lastTap = 0;
      return;
    }
    lastTap = now;
    lastSide = side;
    setTimeout(() => {
      if (lastTap !== now) return;
      if (overlay.classList.contains('idle')) wake();
      else if (!v.paused) overlay.classList.add('idle');
    }, 280);
  });
  function ping(side) {
    const el = side === 'r' ? tapR : tapL;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  // --- Barre de progression (toucher / glisser) ---
  const drawBar = () => {
    const d = v.duration || 0;
    const p = d ? v.currentTime / d : 0;
    bar.style.setProperty('--p', (p * 100).toFixed(2) + '%');
    try {
      const b = v.buffered.length ? v.buffered.end(v.buffered.length - 1) / d : 0;
      bar.style.setProperty('--b', (b * 100).toFixed(2) + '%');
    } catch (e) { /* rien */ }
    time.textContent = `${fmt(v.currentTime)} / ${fmt(d)}`;
  };
  let scrubbing = false;
  const scrubTo = (x) => {
    const r = bar.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (x - r.left) / r.width));
    if (v.duration) v.currentTime = p * v.duration;
    drawBar();
  };
  bar.addEventListener('pointerdown', (e) => { scrubbing = true; bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); scrubTo(e.clientX); wake(); });
  bar.addEventListener('pointermove', (e) => scrubbing && (scrubTo(e.clientX), wake()));
  bar.addEventListener('pointerup', () => { scrubbing = false; bar.classList.remove('drag'); });
  v.addEventListener('timeupdate', drawBar);
  v.addEventListener('progress', drawBar);
  v.addEventListener('play', () => { drawPlay(); wake(); });
  v.addEventListener('pause', () => { drawPlay(); overlay.classList.remove('idle'); persist(); });

  // --- Clavier / manette ---
  const onKey = (e) => {
    if (overlay.querySelector('.sheet-wrap')) return;
    wake();
    if (e.key === 'Escape' && !document.fullscreenElement) {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === ' ' && (e.target === document.body || e.target === v)) {
      e.preventDefault();
      v.paused ? v.play() : v.pause();
    } else if (e.key === 'f') {
      toggleFull();
    } else if (e.key === 'ArrowRight' && !e.target.closest('button')) {
      seekBy(10);
    } else if (e.key === 'ArrowLeft' && !e.target.closest('button')) {
      seekBy(-10);
    }
  };
  document.addEventListener('keydown', onKey, true);
  wake();

  // --- Reprise et progression ---
  const prev = state.progress[videoId];
  v.addEventListener('loadedmetadata', () => {
    if (prev && prev.pos > 30 && prev.pos < v.duration - 60) {
      v.currentTime = prev.pos;
      toast('Reprise à ' + fmt(prev.pos));
    }
    drawBar();
    refreshAudio();
  }, { once: true });
  function persist() {
    if (!v.duration || !isFinite(v.duration)) return;
    saveProgress({
      videoId, id: meta.id, type: meta.type, name: meta.name, poster: meta.poster, background: meta.background,
      season: video ? video.season : undefined, episode: video ? video.episode : undefined,
      pos: v.currentTime, dur: v.duration,
    });
  }
  const tick = setInterval(() => {
    if (!document.body.contains(overlay)) return clearInterval(tick);
    if (!v.paused) persist();
  }, 10000);

  const spinner = h('div', { class: 'player-status' });
  overlay.append(spinner);
  v.addEventListener('playing', () => { boot.classList.add('gone'); spinner.replaceChildren(); });
  v.addEventListener('waiting', () => boot.classList.contains('gone') && spinner.replaceChildren(loader('', 'player')));

  // --- Moteurs de lecture ---
  let hls = null;
  let transcoding = false;
  let lastError = '';
  const showError = (why) => {
    boot.classList.add('gone');
    overlay.classList.add('has-error');
    err.hidden = false;
    spinner.replaceChildren();
    err.replaceChildren(
      h('button', { class: 'round player-error-close', onclick: close, 'aria-label': 'Fermer' }, icon('close')),
      h('h3', {}, 'Lecture impossible ici'),
      h('p', {}, why),
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn primary', 'data-focus': '1', onclick: () => openExternal(url, title) }, icon('external'), isAndroid() ? 'Ouvrir dans un autre lecteur' : 'Ouvrir dans VLC / mpv'),
        onSwitch ? h('button', { class: 'btn', 'data-focus': '1', onclick: () => close().then(onSwitch) }, 'Autre source') : null,
        h('button', { class: 'btn', 'data-focus': '1', onclick: () => navigator.clipboard.writeText(url).then(() => toast('Lien copié')) }, icon('copy'), 'Copier le lien'))
    );
    setTimeout(() => err.querySelector('.btn.primary')?.focus(), 50);
  };
  async function transcode() {
    if (transcoding) return showError('Même converti par le serveur Stremio, ce fichier ne passe pas. Essaie une autre source ou un lecteur externe.');
    transcoding = true;
    if (!(await serverAvailable(true))) {
      if (s.autoSwitch !== false && isAndroid()) {
        setStatus('Format non lisible par le navigateur : ouverture du lecteur externe…');
      }
      return showError(`Le navigateur ne sait pas lire ce fichier (${lastError}). C’est souvent le cas des MKV en HEVC avec un son DTS, AC3 ou TrueHD. ${isAndroid() ? 'Ouvre-le dans VLC ou mpv : ils lisent ces formats.' : 'Lance Stremio sur ce PC pour que Moire le convertisse à la volée, ou ouvre-le dans VLC.'}`);
    }
    setStatus('Conversion par le serveur Stremio…');
    const resume = v.currentTime || (prev ? prev.pos : 0);
    try {
      hls = await attachHls(v, transcodeUrl(url));
      if (hls) hls.on('error', (_, d) => d.fatal && showError('Le serveur Stremio n’a pas pu convertir ce fichier (' + d.details + ').'));
      v.addEventListener('loadedmetadata', () => resume > 30 && (v.currentTime = resume), { once: true });
      v.play().catch(() => {});
    } catch (e) {
      showError('Conversion impossible : ' + e.message);
    }
  }
  v.addEventListener('error', () => {
    const codes = { 1: 'lecture interrompue', 2: 'erreur réseau', 3: 'décodage impossible', 4: 'format non pris en charge ou lien refusé' };
    lastError = (v.error && codes[v.error.code]) || 'erreur inconnue';
    if (hls) return;
    if (s.autoSwitch === false && (s.playerEngine || 'auto') === 'browser') return showError(`Le navigateur ne sait pas lire ce fichier (${lastError}).`);
    transcode();
  });
  // Image noire ou son seul au bout de quelques secondes : le navigateur ne décode pas la vidéo
  if (stream.behaviorHints && stream.behaviorHints.notWebReady) {
    setTimeout(() => {
      if (!transcoding && document.body.contains(overlay) && (v.readyState < 2 || (v.videoWidth === 0 && v.currentTime > 0))) {
        lastError = 'vidéo non décodée';
        transcode();
      }
    }, 8000);
  }

  async function start() {
    const headers = stream.behaviorHints && stream.behaviorHints.proxyHeaders && stream.behaviorHints.proxyHeaders.request;
    const engine = s.playerEngine || 'auto';
    const serverOk = await serverAvailable();
    if (engine === 'server' && serverOk && !isHls(url)) {
      transcoding = true;
      setStatus('Conversion par le serveur Stremio…');
      hls = await attachHls(v, transcodeUrl(url)).catch((e) => { showError('Conversion impossible : ' + e.message); return null; });
      v.play().catch(() => {});
      return;
    }
    let src = url;
    if (headers && Object.keys(headers).length) {
      if (serverOk) src = proxyUrl(url, headers);
      else setStatus('Cette source demande des en-têtes spéciaux : lance Stremio sur ce PC si elle ne démarre pas.');
    }
    if (isHls(url)) {
      try {
        hls = await attachHls(v, src);
        if (hls) {
          let retried = false;
          hls.on('error', async (_, d) => {
            if (!d.fatal) return;
            if (!retried && src === url && (await serverAvailable(true))) {
              retried = true;
              hls.destroy();
              src = proxyUrl(url, headers || {});
              hls = await attachHls(v, src);
              v.play().catch(() => {});
              return;
            }
            showError(`Le flux ne répond pas (${d.details}). ${serverOk ? '' : 'Beaucoup de chaînes demandent le relais du serveur Stremio. '}Essaie une autre source ou un lecteur externe.`);
          });
          hls.on && hls.on('hlsAudioTracksUpdated', refreshAudio);
        }
        v.play().catch(() => {});
        return;
      } catch (e) {
        return showError('Lecteur HLS indisponible : ' + e.message);
      }
    }
    v.src = src;
    v.play().catch(() => {});
  }
  start();

  // --- Pistes audio (HLS ou navigateur qui expose audioTracks) ---
  let audioTracks = [];
  function refreshAudio() {
    if (hls && hls.audioTracks && hls.audioTracks.length) audioTracks = hls.audioTracks.map((t, i) => ({ i, label: t.name || t.lang || `Piste ${i + 1}`, lang: t.lang, on: hls.audioTrack === i }));
    else if (v.audioTracks && v.audioTracks.length) audioTracks = [...v.audioTracks].map((t, i) => ({ i, label: t.label || t.language || `Piste ${i + 1}`, lang: t.language, on: t.enabled }));
    audioBtn.classList.toggle('dim', audioTracks.length < 2);
  }
  function audioSheet() {
    refreshAudio();
    if (audioTracks.length < 2) return toast('Une seule piste audio disponible ici. Pour choisir parmi les pistes d’un MKV, utilise un lecteur externe (VLC).', 4200);
    sheet({ title: 'Piste audio', options: audioTracks.map((t) => ({ value: t.i, label: LANGS[t.lang] || t.label, sub: t.lang && t.label !== t.lang ? t.label : null })), value: audioTracks.find((t) => t.on)?.i, onPick: (i) => {
      if (hls && hls.audioTracks && hls.audioTracks.length) hls.audioTrack = i;
      else [...v.audioTracks].forEach((t, j) => (t.enabled = j === i));
      refreshAudio();
    } });
  }

  // --- Vitesse ---
  function speedSheet() {
    const opts = [0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => ({ value: r, label: r === 1 ? 'Normale (1×)' : `${String(r).replace('.', ',')}×` }));
    sheet({ title: 'Vitesse de lecture', options: opts, value: v.playbackRate, onPick: (r) => (v.playbackRate = r) });
  }

  // --- Moteur : navigateur, conversion Stremio, lecteur externe ---
  function engineSheet() {
    const opts = [
      { value: 'browser', label: 'Navigateur', sub: 'Lecture directe : MP4, WebM, HLS, H.264' },
      { value: 'server', label: 'Conversion Stremio', sub: 'Pour HEVC, DTS, TrueHD… (Stremio doit tourner sur ce PC)' },
      { value: 'external', label: isAndroid() ? 'Ouvrir dans un lecteur externe' : 'Ouvrir dans VLC / mpv', sub: isAndroid() ? 'VLC, mpv, Just Player…' : 'Télécharge un .m3u' },
    ];
    sheet({ title: 'Moteur de lecture', options: opts, value: transcoding ? 'server' : 'browser', onPick: async (val) => {
      if (val === 'external') { v.pause(); openExternal(url, title); return; }
      if (val === 'server' && !transcoding) { lastError = 'conversion demandée'; transcode(); return; }
      if (val === 'browser' && transcoding) {
        transcoding = false;
        if (hls) { hls.destroy(); hls = null; }
        const t = v.currentTime;
        v.src = url;
        v.addEventListener('loadedmetadata', () => (v.currentTime = t), { once: true });
        v.play().catch(() => {});
      }
    } });
  }

  // --- Sous-titres des addons (OpenSubtitles…) ---
  let subs = [];
  let subIdx = -1;
  const extra = {};
  if (stream.behaviorHints && stream.behaviorHints.filename) extra.filename = stream.behaviorHints.filename;
  if (stream.behaviorHints && stream.behaviorHints.videoHash) extra.videoHash = stream.behaviorHints.videoHash;
  // Apparence des sous-titres (réglages) : taille, couleur, style
  const cueStyle = h('style', {});
  const size = { s: '3.4vmin', m: '4.4vmin', l: '5.6vmin', xl: '7vmin' }[s.subSize || 'm'];
  const look = { shadow: 'background: transparent; text-shadow: 0 2px 4px #000, 0 0 2px #000;', outline: 'background: transparent; text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 2px 6px #000;', box: 'background: rgba(0,0,0,.72); text-shadow: none;' }[s.subStyle || 'shadow'];
  cueStyle.textContent = `.pl video::cue { font-size: ${size}; color: ${s.subColor || '#fff'}; font-family: var(--font), system-ui, sans-serif; ${look} }`;
  overlay.append(cueStyle);
  fetchSubtitles(enabledAddons(), meta.type, videoId, extra).then((list) => {
    const pref = s.subLang;
    subs = list.sort((a, b) => (b.lang === pref) - (a.lang === pref));
    subBtn.classList.toggle('dim', !subs.length);
    // Activation automatique dans la langue préférée
    if (s.subAuto !== false && subs.length && subs[0].lang === pref && document.body.contains(overlay)) {
      subIdx = 0;
      loadSub(subs[0]);
    }
  });
  function subsSheet() {
    if (!subs.length) return toast('Aucun sous-titre trouvé. Ajoute un addon de sous-titres (OpenSubtitles) dans les réglages.', 4000);
    sheet({ title: 'Sous-titres', options: [{ value: -1, label: 'Désactivés' }].concat(subs.slice(0, 60).map((x, i) => ({ value: i, label: LANGS[x.lang] || x.lang || '?', sub: x._addon }))), value: subIdx, onPick: (i) => { subIdx = i; loadSub(subs[i]); } });
  }
  let currentTrack = null;
  async function loadSub(x) {
    if (currentTrack) {
      currentTrack.remove();
      currentTrack = null;
    }
    [...v.textTracks].forEach((t) => (t.mode = 'disabled'));
    subBtn.classList.toggle('on', !!x);
    if (!x) return;
    try {
      const r = await fetch(x.url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      const vtt = text.trim().startsWith('WEBVTT') ? text : srtToVtt(text);
      const track = h('track', { kind: 'subtitles', label: LANGS[x.lang] || x.lang, srclang: x.lang || 'und', src: URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })), default: true });
      v.append(track);
      currentTrack = track;
      // Hauteur choisie dans les réglages
      track.addEventListener('load', () => {
        const pos = s.subPos ?? 2;
        [...(track.track.cues || [])].forEach((c) => { c.snapToLines = true; c.line = -(1 + pos); });
      });
      setTimeout(() => [...v.textTracks].forEach((t) => (t.mode = t.label === track.label ? 'showing' : 'disabled')), 100);
    } catch (e) {
      toast('Sous-titre indisponible (' + e.message + ')');
    }
  }
}
