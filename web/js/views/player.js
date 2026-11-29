// Lecteur : <video> HTML5 pour les liens directs, sous-titres des addons, repli vers VLC/mpv.
import { state, enabledAddons, saveProgress } from '../store.js';
import { fetchSubtitles, backdropOf } from '../stremio.js';
import { h, icon, toast, closeOnBack } from '../ui.js';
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

export function openPlayer({ meta, video, videoId, stream, addonName }) {
  const title = video ? `${meta.name} — S${video.season}E${video.episode}` : meta.name;
  const url = stream.url;
  const v = h('video', { class: 'player-video', controls: true, autoplay: true, playsinline: true, crossorigin: 'anonymous', poster: backdropOf(meta) });
  const subSelect = h('select', { class: 'select', title: 'Sous-titres' }, h('option', { value: '' }, 'Sous-titres : aucun'));
  const err = h('div', { class: 'player-error', hidden: true });

  const close = closeOnBack(() => {
    if (hls) hls.destroy();
    persist();
    v.pause();
    v.removeAttribute('src');
    v.load();
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
  const onKey = (e) => {
    if (e.key === 'Escape' && !document.fullscreenElement) {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === ' ' && e.target === document.body) {
      e.preventDefault();
      v.paused ? v.play() : v.pause();
    } else if (e.key === 'f') {
      overlay.requestFullscreen && (document.fullscreenElement ? document.exitFullscreen() : overlay.requestFullscreen());
    } else if (e.key === 'ArrowRight' && !e.target.closest('select')) {
      v.currentTime += 10;
    } else if (e.key === 'ArrowLeft' && !e.target.closest('select')) {
      v.currentTime -= 10;
    }
  };

  const copy = () => {
    navigator.clipboard.writeText(url).then(() => toast('Lien copié'), () => toast('Copie impossible'));
  };

  const top = h('div', { class: 'player-top' },
    h('button', { class: 'round ghost', onclick: close, title: 'Retour' }, icon('left')),
    h('div', { class: 'player-title' }, h('b', {}, title), h('small', { class: 'muted' }, addonName + (stream.name ? ' · ' + stream.name.replace(/\n/g, ' ') : ''))),
    subSelect,
    h('button', { class: 'btn small', onclick: () => m3u(url, title), title: 'Télécharge un fichier .m3u qui s’ouvre dans VLC ou mpv' }, icon('external'), 'VLC / mpv'),
    h('button', { class: 'round ghost', onclick: copy, title: 'Copier le lien' }, icon('copy'))
  );

  const overlay = h('div', { class: 'player' }, v, top, err);
  document.body.append(overlay);
  document.addEventListener('keydown', onKey, true);

  // Masque la barre du haut quand la souris ne bouge plus
  let hideTimer;
  const wake = () => {
    overlay.classList.remove('idle');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => !v.paused && overlay.classList.add('idle'), 3000);
  };
  overlay.addEventListener('mousemove', wake);
  wake();

  // Reprise
  const prev = state.progress[videoId];
  v.addEventListener('loadedmetadata', () => {
    if (prev && prev.pos > 30 && prev.pos < v.duration - 60) {
      v.currentTime = prev.pos;
      toast('Reprise à ' + fmt(prev.pos));
    }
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
  v.addEventListener('pause', persist);

  const status = h('div', { class: 'player-status' }, loader('', 'player'));
  overlay.append(status);
  v.addEventListener('playing', () => status.replaceChildren());
  v.addEventListener('waiting', () => status.replaceChildren(loader('', 'player')));

  let hls = null;
  let transcoding = false;
  let lastError = '';
  const showError = (why) => {
    err.hidden = false;
    status.textContent = '';
    overlay.classList.add('has-error');
    err.replaceChildren(
      h('button', { class: 'round player-error-close', onclick: close, 'aria-label': 'Fermer' }, icon('close')),
      h('h3', {}, 'Lecture impossible ici'),
      h('p', {}, why),
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn primary', onclick: () => m3u(url, title) }, icon('external'), 'Ouvrir dans VLC / mpv'),
        h('button', { class: 'btn', onclick: copy }, icon('copy'), 'Copier le lien'),
        h('button', { class: 'btn', onclick: close }, 'Autre source')
      )
    );
  };
  // Si le navigateur ne sait pas lire le fichier (HEVC, DTS, AC3, MKV…), on passe par le serveur Stremio qui transcode
  async function transcode() {
    if (transcoding) return showError('Même transcodé par le serveur Stremio, ce fichier ne passe pas. Essaie une autre source ou VLC.');
    transcoding = true;
    if (!(await serverAvailable(true))) {
      return showError('Erreur du navigateur : ' + lastError + '. Le format vidéo ou audio (souvent HEVC, DTS ou AC3 dans un MKV) n’est pas lisible par le navigateur, ou le lien a expiré. Lance Stremio sur ce PC : Moire utilisera son serveur pour convertir la vidéo à la volée. Sinon, ouvre-la dans VLC.');
    }
    status.textContent = 'Conversion par le serveur Stremio…';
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
    lastError = (v.error && codes[v.error.code]) || 'inconnue';
    if (hls) return; // géré par hls.js
    transcode();
  });
  // Fichier annoncé incompatible par l'addon : on vérifie si le navigateur décode quelque chose, sinon on transcode
  if (stream.behaviorHints && stream.behaviorHints.notWebReady) {
    setTimeout(() => {
      if (!transcoding && document.body.contains(overlay) && (v.readyState < 2 || (v.videoWidth === 0 && v.currentTime > 0))) transcode();
    }, 8000);
  }
  const origClose = close;

  // Démarrage : flux HLS (chaînes TV, certains addons) via hls.js ; en-têtes requis via le relais Stremio
  async function start() {
    const headers = stream.behaviorHints && stream.behaviorHints.proxyHeaders && stream.behaviorHints.proxyHeaders.request;
    const serverOk = await serverAvailable();
    let src = url;
    if (headers && Object.keys(headers).length) {
      if (serverOk) src = proxyUrl(url, headers);
      else status.textContent = 'Cette source demande des en-têtes spéciaux : lance Stremio sur ce PC si elle ne démarre pas.';
    }
    if (isHls(url)) {
      try {
        hls = await attachHls(v, src);
        if (hls) {
          let retriedViaProxy = false;
          hls.on('error', async (_, d) => {
            if (!d.fatal) return;
            // Échec direct (souvent CORS) : on retente une fois via le relais du serveur Stremio
            if (!retriedViaProxy && src === url && (await serverAvailable(true))) {
              retriedViaProxy = true;
              hls.destroy();
              src = proxyUrl(url, headers || {});
              hls = await attachHls(v, src);
              v.play().catch(() => {});
              return;
            }
            showError(`Le flux ne répond pas (${d.details}). ${serverOk ? '' : 'Lance Stremio sur ce PC pour passer par son relais (indispensable pour beaucoup de chaînes). '}Sinon, essaie une autre source ou VLC.`);
          });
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

  // Sous-titres depuis les addons (OpenSubtitles, etc.)
  const extra = {};
  if (stream.behaviorHints && stream.behaviorHints.filename) extra.filename = stream.behaviorHints.filename;
  if (stream.behaviorHints && stream.behaviorHints.videoHash) extra.videoHash = stream.behaviorHints.videoHash;
  fetchSubtitles(enabledAddons(), meta.type, videoId, extra).then((subs) => {
    if (!subs.length) {
      subSelect.replaceChildren(h('option', { value: '' }, 'Pas de sous-titres'));
      return;
    }
    const pref = state.settings.subLang;
    subs.sort((a, b) => (b.lang === pref) - (a.lang === pref));
    subs.forEach((s, i) => subSelect.append(h('option', { value: String(i) }, `${LANGS[s.lang] || s.lang || '?'} · ${s._addon}`)));
    subSelect.onchange = () => loadSub(subs[Number(subSelect.value)]);
  });

  let currentTrack = null;
  async function loadSub(s) {
    if (currentTrack) {
      currentTrack.remove();
      currentTrack = null;
    }
    if (!s) return;
    try {
      const r = await fetch(s.url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      const vtt = text.trim().startsWith('WEBVTT') ? text : srtToVtt(text);
      const track = h('track', { kind: 'subtitles', label: LANGS[s.lang] || s.lang, srclang: s.lang || 'und', src: URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })), default: true });
      v.append(track);
      currentTrack = track;
      setTimeout(() => {
        [...v.textTracks].forEach((t) => (t.mode = t.label === track.label ? 'showing' : 'disabled'));
      }, 100);
    } catch (e) {
      toast('Sous-titre indisponible (' + e.message + ')');
    }
  }
}

function fmt(s) {
  s = Math.floor(s);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return (hh ? hh + ':' : '') + String(mm).padStart(hh ? 2 : 1, '0') + ':' + String(ss).padStart(2, '0');
}
