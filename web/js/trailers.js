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

// Casting (photos), équipe, recommandations et fiche technique depuis TMDB, dans la langue choisie.
const extrasCache = new Map();
export function getTmdbExtras(meta) {
  if (!state.settings.tmdbKey.trim() || !meta) return Promise.resolve(null);
  const lang = state.settings.trailerLang || 'fr';
  const k = lang + ':' + meta.id;
  if (extrasCache.has(k)) return extrasCache.get(k);
  const p = (async () => {
    let hit = null;
    const m = /^tmdb:(movie|tv):(\d+)/.exec(meta.id);
    if (m) hit = { kind: m[1], id: m[2] };
    else hit = await tmdbFind(meta);
    if (!hit) return null;
    const d = await tmdbGet(`/${hit.kind}/${hit.id}`, { language: lang, append_to_response: 'credits,recommendations,similar,videos,' + (hit.kind === 'tv' ? 'content_ratings' : 'release_dates'), include_video_language: `${lang},en,null` });
    const img = (path, size = 'w185') => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);
    const crew = (d.credits && d.credits.crew) || [];
    // « Similaires » d'abord (demande de l'utilisateur), recommandations en secours
    const recoSrc = (d.similar && d.similar.results && d.similar.results.length ? d.similar.results : (d.recommendations && d.recommendations.results) || []);
    return {
      tmdbId: hit.id,
      kind: hit.kind,
      seasonPosters: Object.fromEntries((d.seasons || []).filter((x) => x.poster_path).map((x) => [x.season_number, img(x.poster_path, 'w342')])),
      overview: d.overview || null,
      tagline: d.tagline || null,
      genres: (d.genres || []).map((g) => g.name),
      cast: ((d.credits && d.credits.cast) || []).slice(0, 20).map((c) => ({ id: c.id, name: c.name, character: c.character, photo: img(c.profile_path) })),
      directors: crew.filter((c) => c.job === 'Director').map((c) => c.name),
      writers: [...new Set(crew.filter((c) => ['Screenplay', 'Writer', 'Novel', 'Story'].includes(c.job)).map((c) => c.name))].slice(0, 4),
      creators: (d.created_by || []).map((c) => c.name),
      composer: crew.filter((c) => c.job === 'Original Music Composer').map((c) => c.name),
      release: d.release_date || d.first_air_date || null,
      runtime: d.runtime || (d.episode_run_time && d.episode_run_time[0]) || null,
      countries: (d.production_countries || []).map((c) => c.name),
      language: d.original_language || null,
      status: d.status || null,
      studios: (d.networks && d.networks.length ? d.networks : d.production_companies || []).slice(0, 3).map((c) => c.name),
      companies: [...(d.networks || []).map((c) => ({ ...c, net: true })), ...(d.production_companies || [])].slice(0, 6).map((c) => ({ id: c.id, net: !!c.net, kind: hit.kind, name: c.name, logo: img(c.logo_path, 'w185') })),
      collection: d.belongs_to_collection ? { id: d.belongs_to_collection.id, name: d.belongs_to_collection.name } : null,
      videos: ((d.videos && d.videos.results) || []).filter((v) => v.site === 'YouTube' && v.key).sort((a, b) => (a.iso_639_1 === lang ? 0 : 1) - (b.iso_639_1 === lang ? 0 : 1) || (a.type === 'Trailer' ? 0 : 1) - (b.type === 'Trailer' ? 0 : 1)).slice(0, 16).map((v) => ({ key: v.key, name: v.name, type: v.type, lang: v.iso_639_1 })),
      certification: certOf(d, hit.kind),
      seasons: d.number_of_seasons || null,
      episodes: d.number_of_episodes || null,
      vote: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null,
      budget: d.budget || null,
      revenue: d.revenue || null,
      recommendations: recoSrc.slice(0, 20).map((r) => ({
        id: `tmdb:${hit.kind}:${r.id}`,
        type: hit.kind === 'tv' ? 'series' : 'movie',
        name: r.title || r.name,
        poster: img(r.poster_path, 'w342'),
        background: img(r.backdrop_path, 'w780'),
        releaseInfo: (r.release_date || r.first_air_date || '').slice(0, 4),
        imdbRating: r.vote_average ? (Math.round(r.vote_average * 10) / 10).toString() : null,
        description: r.overview,
      })),
    };
  })().catch((e) => {
    console.warn('tmdb extras', e);
    return null;
  });
  extrasCache.set(k, p);
  return p;
}

// Classification d'âge (France d'abord, puis États-Unis)
function certOf(d, kind) {
  const pick = (list, get) => {
    for (const c of ['FR', 'US']) {
      const e = (list || []).find((x) => x.iso_3166_1 === c);
      const v = e && get(e);
      if (v) return v;
    }
    return null;
  };
  if (kind === 'tv') return pick(d.content_ratings && d.content_ratings.results, (e) => e.rating);
  return pick(d.release_dates && d.release_dates.results, (e) => (e.release_dates || []).map((r) => r.certification).find(Boolean));
}

const toMeta = (kind) => (r) => ({
  id: `tmdb:${kind}:${r.id}`,
  type: kind === 'tv' ? 'series' : 'movie',
  name: r.title || r.name,
  poster: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : null,
  background: r.backdrop_path ? `https://image.tmdb.org/t/p/w780${r.backdrop_path}` : null,
  releaseInfo: (r.release_date || r.first_air_date || '').slice(0, 4),
  imdbRating: r.vote_average ? (Math.round(r.vote_average * 10) / 10).toString() : null,
  description: r.overview,
});

// Films d'une saga (collection TMDB), dans l'ordre de sortie
export async function getCollection(id) {
  if (!state.settings.tmdbKey.trim()) return null;
  const d = await tmdbGet(`/collection/${id}`, { language: state.settings.trailerLang || 'fr' });
  return { name: d.name, parts: (d.parts || []).filter((p) => p.poster_path).sort((a, b) => (a.release_date || '9').localeCompare(b.release_date || '9')).map(toMeta('movie')) };
}

// Catalogue d'une société de production ou d'une chaîne
export async function getCompanyTitles({ id, kind, net }, page = 1) {
  if (!state.settings.tmdbKey.trim()) return [];
  const k = net ? 'tv' : kind === 'tv' ? 'tv' : 'movie';
  const params = { language: state.settings.trailerLang || 'fr', sort_by: 'popularity.desc', page: String(page) };
  params[net ? 'with_networks' : 'with_companies'] = String(id);
  const d = await tmdbGet(`/discover/${k}`, params);
  return (d.results || []).filter((r) => r.poster_path).map(toMeta(k));
}

// Détail d'une saison : titres et résumés en français, durées, notes, images
const seasonCache = new Map();
export function getSeason(tvId, n) {
  if (!state.settings.tmdbKey.trim()) return Promise.resolve(null);
  const k = tvId + ':' + n;
  if (!seasonCache.has(k)) {
    seasonCache.set(k, tmdbGet(`/tv/${tvId}/season/${n}`, { language: state.settings.trailerLang || 'fr' }).then((d) => {
      const map = {};
      (d.episodes || []).forEach((e) => (map[e.episode_number] = {
        name: e.name, overview: e.overview, runtime: e.runtime, vote: e.vote_average ? (Math.round(e.vote_average * 10) / 10).toString() : null,
        still: e.still_path ? `https://image.tmdb.org/t/p/w500${e.still_path}` : null, air: e.air_date,
      }));
      return map;
    }).catch(() => null));
  }
  return seasonCache.get(k);
}

// Recherche d'acteurs et de réalisateurs (TMDB)
export async function searchPeople(q) {
  if (!state.settings.tmdbKey.trim() || !q.trim()) return [];
  const d = await tmdbGet('/search/person', { query: q.trim(), language: state.settings.trailerLang || 'fr', include_adult: 'false' });
  return (d.results || []).filter((p) => p.profile_path).slice(0, 20).map((p) => ({
    id: p.id, name: p.name, photo: `https://image.tmdb.org/t/p/w185${p.profile_path}`,
    known: (p.known_for || []).map((k) => k.title || k.name).filter(Boolean).slice(0, 2).join(', '),
  }));
}

// Convertit un identifiant TMDB (recommandations) en identifiant IMDb utilisable par les addons
export async function resolveTmdbId(id) {
  const m = /^tmdb:(movie|tv):(\d+)/.exec(id);
  if (!m || !state.settings.tmdbKey.trim()) return null;
  const ext = await tmdbGet(`/${m[1]}/${m[2]}/external_ids`);
  return ext.imdb_id || null;
}

// Fiche d'un acteur : biographie + filmographie (films et séries), dans la langue choisie
export async function getPerson(personId) {
  if (!state.settings.tmdbKey.trim()) return null;
  const lang = state.settings.trailerLang || 'fr';
  const d = await tmdbGet(`/person/${personId}`, { language: lang, append_to_response: 'combined_credits' });
  const img = (path, size) => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);
  const seen = new Set();
  const credits = ((d.combined_credits && d.combined_credits.cast) || [])
    .filter((c) => (c.media_type === 'movie' || c.media_type === 'tv') && c.poster_path && !(c.genre_ids || []).includes(10767))
    .filter((c) => (seen.has(c.media_type + c.id) ? false : seen.add(c.media_type + c.id)))
    .map((c) => ({
      id: `tmdb:${c.media_type}:${c.id}`,
      type: c.media_type === 'tv' ? 'series' : 'movie',
      name: c.title || c.name,
      poster: img(c.poster_path, 'w342'),
      background: img(c.backdrop_path, 'w780'),
      releaseInfo: (c.release_date || c.first_air_date || '').slice(0, 4),
      date: c.release_date || c.first_air_date || '',
      character: c.character,
      popularity: c.popularity || 0,
      votes: c.vote_count || 0,
    }));
  return {
    name: d.name,
    photo: img(d.profile_path, 'h632'),
    bio: d.biography || '',
    birthday: d.birthday,
    deathday: d.deathday,
    place: d.place_of_birth,
    dept: d.known_for_department,
    credits,
  };
}
