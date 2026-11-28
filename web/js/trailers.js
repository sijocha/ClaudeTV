// Choix de la bande-annonce : TMDB (vidéos en français en priorité) puis repli sur Cinemeta.
import { state, enabledAddons } from './store.js';
import { fetchMeta, trailerId, imdbId } from './stremio.js';

const TMDB = 'https://api.themoviedb.org/3';
const CACHE_KEY = 'claudetv.trailers.v1';
const mem = new Map();
let disk = {};
try {
  disk = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
} catch (e) {
  disk = {};
}
let diskTimer;
function persist() {
  clearTimeout(diskTimer);
  diskTimer = setTimeout(() => {
    try {
      const keys = Object.keys(disk);
      if (keys.length > 1500) keys.slice(0, keys.length - 1500).forEach((k) => delete disk[k]);
      localStorage.setItem(CACHE_KEY, JSON.stringify(disk));
    } catch (e) {
      /* quota */
    }
  }, 500);
}

async function tmdbGet(path, params = {}) {
  const key = state.settings.tmdbKey.trim();
  const qs = new URLSearchParams(params);
  const headers = {};
  // Clé v3 (32 caractères) en paramètre, jeton v4 (long) en en-tête
  if (key.length > 40) headers.Authorization = 'Bearer ' + key;
  else qs.set('api_key', key);
  const r = await fetch(`${TMDB}${path}?${qs}`, { headers });
  if (!r.ok) throw new Error('TMDB ' + r.status);
  return r.json();
}

const TYPE_RANK = { Trailer: 0, Teaser: 1, Clip: 2, Featurette: 3 };

function pickVideo(results, lang) {
  const yt = (results || []).filter((v) => v.site === 'YouTube' && v.key && TYPE_RANK[v.type] !== undefined);
  const score = (v) => (v.iso_639_1 === lang ? 0 : v.iso_639_1 === 'en' ? 10 : 20) + TYPE_RANK[v.type] * 2 + (v.official ? 0 : 1);
  yt.sort((a, b) => score(a) - score(b) || new Date(b.published_at || 0) - new Date(a.published_at || 0));
  return yt[0] ? { ytId: yt[0].key, lang: yt[0].iso_639_1, type: yt[0].type } : null;
}

const findCache = new Map();
function tmdbFind(meta) {
  const imdb = imdbId(meta.id);
  if (!imdb) return Promise.resolve(null);
  if (findCache.has(imdb)) return findCache.get(imdb);
  const p = tmdbGet(`/find/${imdb}`, { external_source: 'imdb_id' }).then((found) => {
    const isTv = meta.type === 'series' || (!found.movie_results?.length && found.tv_results?.length);
    const hit = isTv ? found.tv_results?.[0] : found.movie_results?.[0];
    return hit ? { id: hit.id, kind: isTv ? 'tv' : 'movie' } : null;
  });
  findCache.set(imdb, p);
  p.catch(() => findCache.delete(imdb));
  return p;
}

// Titre, résumé et genres dans la langue choisie (TMDB). Null sans clé TMDB.
const infoCache = new Map();
export function getLocalInfo(meta) {
  if (!state.settings.tmdbKey.trim() || !meta || !imdbId(meta.id)) return Promise.resolve(null);
  const lang = state.settings.trailerLang || 'fr';
  const k = lang + ':' + meta.id;
  if (infoCache.has(k)) return infoCache.get(k);
  const p = (async () => {
    const hit = await tmdbFind(meta);
    if (!hit) return null;
    const d = await tmdbGet(`/${hit.kind}/${hit.id}`, { language: lang });
    return {
      title: d.title || d.name || null,
      overview: d.overview || null,
      genres: (d.genres || []).map((g) => g.name),
      tagline: d.tagline || null,
    };
  })().catch(() => null);
  infoCache.set(k, p);
  return p;
}

async function fromTmdb(meta) {
  const lang = state.settings.trailerLang || 'fr';
  const hit = await tmdbFind(meta);
  if (!hit) return null;
  const { id, kind } = hit;
  const videos = await tmdbGet(`/${kind}/${id}/videos`, { include_video_language: `${lang},en,null` });
  return pickVideo(videos.results, lang);
}

// Renvoie { ytId, lang } ou null. Mis en cache (mémoire + navigateur).
export function getTrailer(meta) {
  if (!meta || !meta.id) return Promise.resolve(null);
  const useTmdb = !!state.settings.tmdbKey.trim();
  const cacheId = `${useTmdb ? state.settings.trailerLang : 'cm'}:${meta.id}`;
  if (mem.has(cacheId)) return mem.get(cacheId);
  if (disk[cacheId] !== undefined) return Promise.resolve(disk[cacheId]);
  const p = (async () => {
    if (useTmdb) {
      try {
        const v = await fromTmdb(meta);
        if (v) return v;
      } catch (e) {
        console.warn('tmdb', e);
      }
    }
    let yt = trailerId(meta);
    if (!yt) {
      const full = await fetchMeta(enabledAddons(), meta.type, meta.id).catch(() => null);
      yt = trailerId(full);
    }
    return yt ? { ytId: yt, lang: 'en' } : null;
  })();
  mem.set(cacheId, p);
  p.then((v) => {
    disk[cacheId] = v;
    persist();
  }).catch(() => mem.delete(cacheId));
  return p;
}

export async function testTmdbKey() {
  await tmdbGet('/configuration');
  return true;
}

export function clearTrailerCache() {
  mem.clear();
  infoCache.clear();
  findCache.clear();
  disk = {};
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch (e) {
    /* ignore */
  }
}
