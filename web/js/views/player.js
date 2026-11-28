// Lecteur : <video> HTML5 pour les liens directs, sous-titres des addons, repli vers VLC/mpv.
import { state, enabledAddons, saveProgress } from '../store.js';
import { fetchSubtitles, backdropOf } from '../stremio.js';
import { h, icon, toast } from '../ui.js';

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

  const close = () => {
    persist();
    v.pause();
    v.removeAttribute('src');
    v.load();
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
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

  v.addEventListener('error', () => {
    err.hidden = false;
    err.replaceChildren(
      h('h3', {}, 'Ce fichier ne se lit pas dans le navigateur'),
      h('p', {}, 'Le format vidéo ou audio (souvent HEVC, DTS ou AC3 dans un MKV) n’est pas pris en charge ici. Ouvre-le dans VLC ou mpv, ou choisis une autre source.'),
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn primary', onclick: () => m3u(url, title) }, icon('external'), 'Ouvrir dans VLC / mpv'),
        h('button', { class: 'btn', onclick: copy }, icon('copy'), 'Copier le lien'),
        h('button', { class: 'btn', onclick: close }, 'Autre source')
      )
    );
  });

  v.src = url;
  v.play().catch(() => {});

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
