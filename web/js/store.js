// État persistant (localStorage) : réglages, addons, catalogues, bibliothèque.

const KEY = 'claudetv.v1'; // clé conservée pour ne pas perdre les réglages existants

export const DEFAULT_ADDONS = [
  'https://v3-cinemeta.strem.io/manifest.json',
];

export const THEMES = {
  moire: { name: 'Moire', bg: '#111112', surface: '#1a1a1b', text: '#efece6', muted: '#a7a39c', accent: '#ff7a45', font: 'grotesk', titleFont: 'orbitron', radius: 6, ambient: true, techno: true },
  netflix: { name: 'Rouge cinéma', bg: '#0b0b0d', surface: '#17171b', text: '#f5f5f7', muted: '#a0a0aa', accent: '#e50914' },
  midnight: { name: 'Minuit', bg: '#080b14', surface: '#121829', text: '#eef1fb', muted: '#8d96b3', accent: '#5b8cff' },
  ocean: { name: 'Océan', bg: '#04121a', surface: '#0b2230', text: '#e8f6fb', muted: '#86a9b8', accent: '#18c3d6' },
  emerald: { name: 'Émeraude', bg: '#06110c', surface: '#10211a', text: '#eafaf2', muted: '#8db3a1', accent: '#1fd18a' },
  gold: { name: 'Or', bg: '#0e0c08', surface: '#1d1912', text: '#fbf6ea', muted: '#b3a78b', accent: '#e8b64c' },
  violet: { name: 'Violet', bg: '#0c0812', surface: '#1b1326', text: '#f4eefc', muted: '#a596b8', accent: '#a46bff' },
  rose: { name: 'Rose', bg: '#120a0d', surface: '#24141a', text: '#fcf0f3', muted: '#b896a1', accent: '#ff5c8a' },
  amoled: { name: 'Noir AMOLED', bg: '#000000', surface: '#101010', text: '#ffffff', muted: '#9a9a9a', accent: '#ffffff' },
  light: { name: 'Clair', bg: '#f3f3f5', surface: '#ffffff', text: '#141418', muted: '#62626e', accent: '#e50914' },
  // Inspirés de Planning Centrale : noir mat, crème, filets gris, touche orange, polices éditoriales
  planning: { name: 'Planning', bg: '#151515', surface: '#1c1c1b', text: '#f2f1ee', muted: '#b2b6b1', accent: '#ff6a2a', font: 'barlow', titleFont: 'schibsted', radius: 7, flat: true },
  planningLight: { name: 'Planning clair', bg: '#f2f1ee', surface: '#fbfaf7', text: '#151515', muted: '#575651', accent: '#c43b00', font: 'barlow', titleFont: 'schibsted', radius: 7, flat: true, light: true },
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

export const state = {
  settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) },
  addons: saved.addons || [], // [{ url, manifest, enabled }]
  catalogs: saved.catalogs || {}, // key -> { enabled, order, style, hero }
  library: saved.library || {}, // id -> meta léger
  progress: saved.progress || {}, // videoId -> { id, type, name, poster, pos, dur, t, season, episode }
  firstRun: !saved.addons,
};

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
      const { settings, addons, catalogs, library, progress } = state;
      localStorage.setItem(KEY, JSON.stringify({ settings, addons, catalogs, library, progress }));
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
  const { settings, addons, catalogs, library, progress } = state;
  return JSON.stringify({ claudetv: 1, settings, addons, catalogs, library, progress }, null, 2);
}

export function importData(json) {
  const d = JSON.parse(json);
  if (!d.claudetv) throw new Error('Fichier non reconnu');
  Object.assign(state, {
    settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) },
    addons: d.addons || [],
    catalogs: d.catalogs || {},
    library: d.library || {},
    progress: d.progress || {},
  });
  emit('all');
}

export function resetSettings() {
  state.settings = { ...DEFAULT_SETTINGS };
  emit('all');
}
