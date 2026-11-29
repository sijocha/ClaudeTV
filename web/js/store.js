// État persistant (localStorage) : réglages, addons, catalogues, bibliothèque.

const KEY = 'claudetv.v1'; // clé conservée pour ne pas perdre les réglages existants

export const DEFAULT_ADDONS = [
  'https://v3-cinemeta.strem.io/manifest.json',
];

export const THEMES = {
  moire: { name: 'Moire sombre', bg: '#111112', surface: '#1a1a1b', text: '#efece6', muted: '#a7a39c', accent: '#efece6', font: 'grotesk', titleFont: 'orbitron', radius: 6, ambient: true, techno: true, tiles: 'chamfer' },
  moireLight: { name: 'Moire clair', bg: '#f2f1ee', surface: '#fbfaf7', text: '#151515', muted: '#575651', accent: '#1b1b1b', font: 'grotesk', titleFont: 'orbitron', radius: 6, ambient: true, techno: true, light: true, tiles: 'chamfer' },
  netflix: { name: 'MoireFlix', bg: '#141414', surface: '#1f1f1f', text: '#ffffff', muted: '#b3b3b3', accent: '#e50914', font: 'modern', titleFont: 'cinema', radius: 12, tiles: 'round', rounded: true, ambient: true, glass: true },
};

export const FONTS = {
  modern: { name: 'Moderne', css: "'Inter', system-ui, sans-serif" },
  rounded: { name: 'Arrondie', css: "'Nunito', system-ui, sans-serif" },
  cinema: { name: 'Cinéma', css: "'Bebas Neue', 'Inter', sans-serif", titleOnly: true },
  classic: { name: 'Classique', css: "'Playfair Display', Georgia, serif", titleOnly: true },
  barlow: { name: 'Condensée', css: "'Barlow Semi Condensed', 'Arial Narrow', system-ui, sans-serif" },
  schibsted: { name: 'Éditoriale', css: "'Schibsted Grotesk', 'Barlow Semi Condensed', system-ui, sans-serif", titleOnly: true },
  mono: { name: 'Mono', css: "'IBM Plex Mono', ui-monospace, monospace", titleOnly: true },
  grotesk: { name: 'Grotesk', css: "'Space Grotesk', 'Inter', system-ui, sans-serif" },
  orbitron: { name: 'Techno', css: "'Orbitron', 'Space Grotesk', sans-serif", titleOnly: true },
};

export const CARD_STYLES = {
  poster: 'Affiches',
  landscape: 'Paysage',
  compact: 'Petites cartes',
  wall: 'Mur d’affiches (Kodi)',
};

const DEFAULT_SETTINGS = {
  nav: 'top', // top | left | bottom
  theme: 'moire',
  accent: '', // vide = couleur du thème
  font: 'grotesk',
  titleFont: 'orbitron',
  radius: 6,
  cardStyle: 'poster',
  cardSize: 'M', // S | M | L
  tileShape: 'chamfer', // chamfer (biseauté, ciselé) | round
  askProfile: true,
  navLabels: false,
  playerMode: 'internal',
  navOrder: ['/', '/movies', '/series', '/tv', '/search', '/library', '/settings'],
  seasonView: 'text',
  subAuto: true,
  subSize: 'm',
  subStyle: 'shadow',
  subColor: '#ffffff',
  subPos: 2,
  watched: {},
  externalApp: 'ask',
  playerEngine: 'auto',
  autoSwitch: true,
  playerFit: 'contain',
  tvTab: 'auto',
  tvHidden: {},
  showMore: false, // grosse tuile « Voir + » en fin de rangée
  hero: true,
  heroInterval: 30,
  heroTrailer: true,
  focusTrailer: true,
  previewMode: 'backdrop', // backdrop (fond plein écran, façon TV) | popup (carte agrandie)
  trailerDelay: 0.8,
  trailerLang: 'fr',
  tmdbKey: '',
  trailerMuted: false,
  animations: true,
  intro: true, // animation du logo au démarrage
  blur: true,
  subLang: 'fre',
  streamingServer: 'http://127.0.0.1:11470',
  useServer: true,
};

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('store load', e);
  }
  return null;
}

const saved = load() || {};

// --- Profils : chacun a ses réglages, sa liste, sa progression et ses catalogues ; les addons sont partagés ---
export const PROFILE_COLORS = ['#ff7a45', '#5b8cff', '#1fd18a', '#e8b64c', '#a46bff', '#ff5c8a', '#18c3d6', '#efece6'];
let profiles = saved.profiles || {
  p1: { name: 'Moi', color: PROFILE_COLORS[0], settings: saved.settings || {}, catalogs: saved.catalogs || {}, library: saved.library || {}, progress: saved.progress || {} },
};
let current = saved.current && profiles[saved.current] ? saved.current : Object.keys(profiles)[0];

export const state = {
  settings: { ...DEFAULT_SETTINGS, ...(profiles[current].settings || {}) },
  addons: saved.addons || [], // [{ url, manifest, enabled }]
  catalogs: profiles[current].catalogs || {}, // key -> { enabled, order, style, hero }
  library: profiles[current].library || {}, // id -> meta léger
  progress: profiles[current].progress || {}, // videoId -> { id, type, name, poster, pos, dur, t, season, episode }
  firstRun: !saved.addons,
  profileId: current,
};

function flushProfile() {
  profiles[current] = { ...profiles[current], settings: state.settings, catalogs: state.catalogs, library: state.library, progress: state.progress };
}

export function listProfiles() {
  return Object.entries(profiles).map(([id, p]) => ({ id, name: p.name, color: p.color }));
}
export function currentProfile() {
  return { id: current, ...profiles[current] };
}
export function switchProfile(id) {
  if (!profiles[id] || id === current) return;
  flushProfile();
  current = id;
  const p = profiles[id];
  Object.assign(state, {
    settings: { ...DEFAULT_SETTINGS, ...(p.settings || {}) },
    catalogs: p.catalogs || {},
    library: p.library || {},
    progress: p.progress || {},
    profileId: id,
  });
  emit('all');
}
export function createProfile(name, color) {
  flushProfile();
  const id = 'p' + Date.now().toString(36);
  const s = { ...DEFAULT_SETTINGS, tmdbKey: state.settings.tmdbKey, streamingServer: state.settings.streamingServer, moireV5: true, intervalV4: true, backdropV3: true, soundV2: true };
  profiles[id] = { name: name || 'Profil', color: color || PROFILE_COLORS[Object.keys(profiles).length % PROFILE_COLORS.length], settings: s, catalogs: { ...state.catalogs }, library: {}, progress: {} };
  save();
  return id;
}
export function updateProfile(id, patch) {
  if (!profiles[id]) return;
  profiles[id] = { ...profiles[id], ...patch };
  emit('profiles');
}
export function deleteProfile(id) {
  if (!profiles[id] || Object.keys(profiles).length < 2) return;
  if (id === current) switchProfile(Object.keys(profiles).find((k) => k !== id));
  delete profiles[id];
  emit('profiles');
}

// Migration v8 : menu « Souffle » en icônes seules, accent monochrome
if (!state.settings.souffleV8) {
  state.settings.navLabels = false;
  if (THEMES[state.settings.theme]?.techno) state.settings.accent = '';
  state.settings.souffleV8 = true;
  setTimeout(() => save(), 0);
}

// Migration v7 : la forme des tuiles suit le thème
if (!state.settings.tilesV7) {
  state.settings.tileShape = (THEMES[state.settings.theme] || {}).tiles || 'chamfer';
  state.settings.tilesV7 = true;
  setTimeout(() => save(), 0);
}

// Migration v6 : trois thèmes seulement
if (!THEMES[state.settings.theme]) {
  state.settings.theme = 'moire';
  setTimeout(() => save(), 0);
}

// Migration v5 : identité MOIRE (thème par défaut)
if (!state.settings.moireV5) {
  Object.assign(state.settings, { theme: 'moire', accent: '', font: 'grotesk', titleFont: 'orbitron', radius: 6, moireV5: true });
  setTimeout(() => save(), 0);
}

// Migration v4 : durée des extraits du header
if (!state.settings.intervalV4) {
  if (state.settings.heroInterval < 15) state.settings.heroInterval = 30;
  state.settings.intervalV4 = true;
  setTimeout(() => save(), 0);
}

// Migration v3 : aperçu dans la moitié haute de l'écran (plus dans la tuile)
if (!state.settings.backdropV3) {
  state.settings.previewMode = 'backdrop';
  state.settings.backdropV3 = true;
  setTimeout(() => save(), 0);
}

// Migration : son des bandes-annonces activé par défaut (v2)
if (!state.settings.soundV2) {
  state.settings.trailerMuted = false;
  state.settings.soundV2 = true;
  setTimeout(() => save(), 0);
}

let saveTimer = null;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      flushProfile();
      localStorage.setItem(KEY, JSON.stringify({ v: 2, profiles, current, addons: state.addons }));
    } catch (e) {
      console.warn('store save', e);
    }
  }, 150);
}

const listeners = new Set();
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function emit(what) {
  save();
  listeners.forEach((fn) => fn(what));
}

export function setSetting(k, v) {
  state.settings[k] = v;
  emit('settings:' + k);
}

export function catalogKey(addon, cat) {
  return `${addon.manifest.id}|${cat.type}|${cat.id}`;
}

function catalogRequiresExtra(cat) {
  const extra = cat.extra || [];
  const required = (cat.extraRequired || []).concat(extra.filter((e) => e.isRequired).map((e) => e.name));
  return required.length > 0;
}

// Liste ordonnée des catalogues affichables sur l'accueil
export function allCatalogs() {
  const list = [];
  state.addons.forEach((addon, ai) => {
    if (!addon.enabled) return;
    (addon.manifest.catalogs || []).forEach((cat, ci) => {
      if (catalogRequiresExtra(cat)) return;
      const key = catalogKey(addon, cat);
      const pref = state.catalogs[key] || {};
      list.push({
        key,
        addon,
        cat,
        enabled: pref.enabled !== false,
        order: pref.order ?? ai * 100 + ci,
        style: pref.style || '',
        hero: !!pref.hero,
      });
    });
  });
  return list.sort((a, b) => a.order - b.order);
}

export function setCatalogPref(key, patch) {
  state.catalogs[key] = { ...(state.catalogs[key] || {}), ...patch };
  emit('catalogs');
}

export function moveCatalog(key, dir) {
  const list = allCatalogs();
  const i = list.findIndex((c) => c.key === key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((c, idx) => {
    state.catalogs[c.key] = { ...(state.catalogs[c.key] || {}), order: idx };
  });
  emit('catalogs');
}

export function enabledAddons() {
  return state.addons.filter((a) => a.enabled);
}

export function lite(meta) {
  return {
    id: meta.id,
    type: meta.type,
    name: meta.name,
    poster: meta.poster,
    background: meta.background,
    logo: meta.logo,
    releaseInfo: meta.releaseInfo,
    imdbRating: meta.imdbRating,
  };
}

export function toggleLibrary(meta) {
  if (state.library[meta.id]) delete state.library[meta.id];
  else state.library[meta.id] = { ...lite(meta), addedAt: Date.now() };
  emit('library');
  return !!state.library[meta.id];
}

export function saveProgress(entry) {
  if (!entry.dur || entry.dur < 60) return;
  if (entry.pos / entry.dur > 0.93) delete state.progress[entry.videoId];
  else state.progress[entry.videoId] = { ...entry, t: Date.now() };
  emit('progress');
}

// Épisodes / films marqués comme vus (par profil)
export function isWatched(id) {
  return !!(state.settings.watched || {})[id];
}
export function setWatched(ids, on) {
  const w = { ...(state.settings.watched || {}) };
  ids.forEach((id) => {
    if (on) { w[id] = Date.now(); delete state.progress[id]; } else delete w[id];
  });
  state.settings.watched = w;
  emit('watched');
}

export function continueWatching() {
  // Une seule entrée par titre (le plus récent)
  const byTitle = new Map();
  Object.values(state.progress)
    .sort((a, b) => b.t - a.t)
    .forEach((p) => {
      if (!byTitle.has(p.id)) byTitle.set(p.id, p);
    });
  return [...byTitle.values()];
}

export function exportData() {
  flushProfile();
  return JSON.stringify({ claudetv: 2, profiles, current, addons: state.addons }, null, 2);
}

export function importData(json) {
  const d = JSON.parse(json);
  if (!d.claudetv) throw new Error('Fichier non reconnu');
  if (d.profiles) {
    profiles = d.profiles;
    current = d.current && profiles[d.current] ? d.current : Object.keys(profiles)[0];
  } else {
    profiles = { p1: { name: 'Moi', color: PROFILE_COLORS[0], settings: d.settings || {}, catalogs: d.catalogs || {}, library: d.library || {}, progress: d.progress || {} } };
    current = 'p1';
  }
  const p = profiles[current];
  Object.assign(state, {
    settings: { ...DEFAULT_SETTINGS, ...(p.settings || {}) },
    addons: d.addons || [],
    catalogs: p.catalogs || {},
    library: p.library || {},
    progress: p.progress || {},
    profileId: current,
  });
  emit('all');
}

export function resetSettings() {
  state.settings = { ...DEFAULT_SETTINGS };
  emit('all');
}
