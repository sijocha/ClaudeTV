// Serveur de streaming de Stremio (installé avec Stremio sur le PC, port 11470).
// Il lit les torrents et transcode à la volée les formats que le navigateur ne sait pas lire.
import { state } from './store.js';

let alive = null;
let checkedAt = 0;

export function serverBase() {
  return (state.settings.streamingServer || 'http://127.0.0.1:11470').replace(/\/+$/, '');
}

export async function serverAvailable(force = false) {
  if (!state.settings.useServer) return false;
  if (!force && alive !== null && Date.now() - checkedAt < 30000) return alive;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const r = await fetch(`${serverBase()}/settings`, { signal: ctrl.signal });
    clearTimeout(t);
    alive = r.ok;
  } catch (e) {
    alive = false;
  }
  checkedAt = Date.now();
  return alive;
}

const VIDEO_EXT = /\.(mkv|mp4|avi|mov|m4v|webm|ts|wmv|flv|mpg|mpeg)$/i;

// URL HTTP locale d'un fichier de torrent
export async function torrentUrl(stream) {
  const base = serverBase();
  const hash = stream.infoHash.toLowerCase();
  if (stream.fileIdx !== undefined && stream.fileIdx !== null) return `${base}/${hash}/${stream.fileIdx}`;
  const sources = ['dht:' + hash].concat((stream.sources || []).filter((x) => typeof x === 'string'));
  const r = await fetch(`${base}/${hash}/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ torrent: { infoHash: hash }, peerSearch: { sources, min: 40, max: 150 } }),
  });
  if (!r.ok) throw new Error('serveur ' + r.status);
  const info = await r.json();
  const files = info.files || [];
  let best = 0;
  let size = -1;
  files.forEach((f, i) => {
    if (VIDEO_EXT.test(f.name || f.path || '') && f.length > size) {
      size = f.length;
      best = i;
    }
  });
  return `${base}/${hash}/${best}`;
}

// Flux HLS transcodé (H.264 + AAC stéréo) d'une URL vidéo quelconque
export function transcodeUrl(mediaUrl) {
  const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const q = new URLSearchParams();
  q.set('mediaURL', mediaUrl);
  q.append('videoCodecs', 'h264');
  q.append('audioCodecs', 'aac');
  q.append('audioCodecs', 'mp3');
  q.set('maxAudioChannels', '2');
  return `${serverBase()}/hlsv2/${id}/master.m3u8?${q}`;
}

let hlsLib = null;
export async function attachHls(video, url) {
  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = url;
    return null;
  }
  if (!hlsLib) hlsLib = (await import('https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.mjs')).default;
  if (!hlsLib.isSupported()) throw new Error('HLS non pris en charge');
  const hls = new hlsLib({ maxBufferLength: 60 });
  hls.loadSource(url);
  hls.attachMedia(video);
  return hls;
}

// Relais du serveur Stremio : ajoute les en-têtes exigés par certaines chaînes (Referer, User-Agent…)
// et contourne les restrictions CORS. Format : /proxy/d=<origine>&h=<En-tête:valeur>/<chemin>?<requête>
export function proxyUrl(mediaUrl, headers = {}) {
  const u = new URL(mediaUrl);
  const parts = ['d=' + encodeURIComponent(u.origin)];
  Object.entries(headers || {}).forEach(([k, v]) => parts.push('h=' + encodeURIComponent(`${k}:${v}`)));
  return `${serverBase()}/proxy/${parts.join('&')}${u.pathname}${u.search}`;
}

export function isHls(url) {
  return /\.m3u8(\?|$)/i.test(url) || /\/hls\/|format=m3u8|type=m3u8/i.test(url);
}
