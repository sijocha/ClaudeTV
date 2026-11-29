// Client minimal du protocole d'addons Stremio (HTTP + JSON).
// Doc : https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md

const cache = new Map();
const CACHE_MS = 10 * 60 * 1000;

export function baseUrl(manifestUrl) {
  let u = manifestUrl.trim();
  if (u.startsWith('stremio://')) u = 'https://' + u.slice('stremio://'.length);
  return u.replace(/\/manifest\.json(\?.*)?$/, '');
}

export function normalizeManifestUrl(u) {
  u = u.trim();
  if (u.startsWith('stremio://')) u = 'https://' + u.slice('stremio://'.length);
  if (!/\/manifest\.json(\?.*)?$/.test(u)) u = u.replace(/\/+$/, '') + '/manifest.json';
  return u;
}

async function getJson(url, { timeout = 15000, useCache = true } = {}) {
  const hit = useCache && cache.get(url);
  if (hit && Date.now() - hit.t < CACHE_MS) return hit.p;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  const p = fetch(url, { signal: ctrl.signal })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .finally(() => clearTimeout(timer));
  if (useCache) {
    cache.set(url, { t: Date.now(), p });
    p.catch(() => cache.delete(url));
  }
  return p;
}

export async function fetchManifest(manifestUrl) {
  return getJson(normalizeManifestUrl(manifestUrl), { useCache: false });
}

// Une ressource peut être "stream" ou { name: "stream", types: [...], idPrefixes: [...] }
export function supports(manifest, resource, type, id) {
  const res = (manifest.resources || []).find((r) => (typeof r === 'string' ? r : r.name) === resource);
  if (!res) return false;
  const types = (typeof res === 'object' && res.types) || manifest.types || [];
  if (type && types.length && !types.includes(type)) return false;
  const prefixes = (typeof res === 'object' && res.idPrefixes) || manifest.idPrefixes;
  if (id && prefixes && prefixes.length && !prefixes.some((p) => id.startsWith(p))) return false;
  return true;
}

function extraPath(extra) {
  const parts = Object.entries(extra || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return parts.length ? '/' + parts.join('&') : '';
}

export async function fetchCatalog(addon, type, catalogId, extra) {
  const url = `${baseUrl(addon.url)}/catalog/${type}/${encodeURIComponent(catalogId)}${extraPath(extra)}.json`;
  const data = await getJson(url);
  return data.metas || [];
}

export async function fetchMeta(addons, type, id) {
  const candidates = addons.filter((a) => supports(a.manifest, 'meta', type, id));
  for (const a of candidates) {
    try {
      const data = await getJson(`${baseUrl(a.url)}/meta/${type}/${encodeURIComponent(id)}.json`);
      if (data && data.meta) return { ...data.meta, _addon: a.manifest.name };
    } catch (e) {
      console.warn('meta', a.manifest.name, e);
    }
  }
  return null;
}

// Appelle tous les addons de sources en parallèle et renvoie les résultats au fil de l'eau.
export function fetchStreams(addons, type, id, onResult) {
  const candidates = addons.filter((a) => supports(a.manifest, 'stream', type, id));
  return Promise.allSettled(
    candidates.map(async (a) => {
      try {
        const data = await getJson(`${baseUrl(a.url)}/stream/${type}/${encodeURIComponent(id)}.json`, { timeout: 30000 });
        onResult(a, data.streams || [], null);
      } catch (e) {
        onResult(a, [], e);
      }
    })
  );
}

export async function fetchSubtitles(addons, type, id, extra) {
  const candidates = addons.filter((a) => supports(a.manifest, 'subtitles', type, id));
  const results = await Promise.allSettled(
    candidates.map((a) =>
      getJson(`${baseUrl(a.url)}/subtitles/${type}/${encodeURIComponent(id)}${extraPath(extra)}.json`).then((d) =>
        (d.subtitles || []).map((s) => ({ ...s, _addon: a.manifest.name }))
      )
    )
  );
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
}

// Bande-annonce YouTube d'une fiche (Cinemeta fournit trailers / trailerStreams)
export function trailerId(meta) {
  if (!meta) return null;
  const ts = meta.trailerStreams && meta.trailerStreams.find((t) => t.ytId);
  if (ts) return ts.ytId;
  const t = meta.trailers && meta.trailers.find((x) => x.source && (!x.type || x.type === 'Trailer'));
  return t ? t.source : null;
}

export function imdbId(id) {
  const m = /^(tt\d+)/.exec(id || '');
  return m ? m[1] : null;
}

export function backdropOf(meta) {
  if (meta.background) return meta.background;
  const imdb = imdbId(meta.id);
  return imdb ? `https://images.metahub.space/background/large/${imdb}/img` : meta.poster;
}

export function logoOf(meta) {
  if (meta.logo) return meta.logo;
  const imdb = imdbId(meta.id);
  return imdb ? `https://images.metahub.space/logo/medium/${imdb}/img` : null;
}

export function landscapeOf(meta) {
  const imdb = imdbId(meta.id);
  return meta.background || (imdb ? `https://images.metahub.space/background/medium/${imdb}/img` : meta.poster);
}

// --- Import depuis un compte Stremio (l'utilisateur saisit lui-même ses identifiants) ---
const STREMIO_API = 'https://api.strem.io/api';

export async function stremioLogin(email, password) {
  const r = await fetch(`${STREMIO_API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'Login', email, password, facebook: false }),
  });
  const data = await r.json();
  if (data.error || !data.result) throw new Error((data.error && data.error.message) || 'Connexion refusée');
  return data.result.authKey;
}

export async function stremioAddons(authKey) {
  const r = await fetch(`${STREMIO_API}/addonCollectionGet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'AddonCollectionGet', authKey, update: true }),
  });
  const data = await r.json();
  if (data.error || !data.result) throw new Error((data.error && data.error.message) || 'Lecture impossible');
  return (data.result.addons || []).map((a) => ({ url: a.transportUrl, manifest: a.manifest }));
}

// Bibliothèque du compte Stremio (films et séries enregistrés)
export async function stremioLibrary(authKey) {
  const r = await fetch(`${STREMIO_API}/datastoreGet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ authKey, collection: 'libraryItem', ids: [], all: true }),
  });
  const data = await r.json();
  if (data.error || !data.result) throw new Error((data.error && data.error.message) || 'Lecture impossible');
  return (data.result || [])
    .filter((x) => x && x._id && !x.removed && !x.temp && (x.type === 'movie' || x.type === 'series'))
    .map((x) => ({ id: x._id, type: x.type, name: x.name, poster: x.poster, addedAt: Date.parse(x._ctime) || Date.now() }));
}
