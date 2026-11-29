// Recherche (catalogues qui acceptent « search ») et Ma liste.
import { state, enabledAddons, continueWatching, catalogKey, setSetting, toggleLibrary, emit } from '../store.js';
import { fetchCatalog } from '../stremio.js';
import { h, icon, row, card, skeletonRow, emptyState, go, detailPath, dropdown, sheet, toast } from '../ui.js';
import { loader } from '../brand.js';
import { searchPeople } from '../trailers.js';

function searchCatalogs() {
  const out = [];
  enabledAddons().forEach((addon) => {
    (addon.manifest.catalogs || []).forEach((cat) => {
      const extras = (cat.extra || []).map((e) => e.name).concat(cat.extraSupported || []);
      if (extras.includes('search')) out.push({ addon, cat });
    });
  });
  return out;
}

// Catalogues « à parcourir » pour Découvrir : sans paramètre obligatoire, ou avec un genre obligatoire
function discoverCatalogs() {
  const out = [];
  enabledAddons().forEach((addon) => {
    (addon.manifest.catalogs || []).forEach((cat) => {
      if (cat.type !== 'movie' && cat.type !== 'series') return;
      const extra = cat.extra || [];
      const required = (cat.extraRequired || []).concat(extra.filter((e) => e.isRequired).map((e) => e.name));
      if (required.some((r) => r !== 'genre')) return;
      const g = extra.find((e) => e.name === 'genre');
      if (required.includes('genre') && !(g && g.options && g.options.length)) return;
      out.push({ key: catalogKey(addon, cat), addon, cat, genres: (g && g.options) || [], genreRequired: required.includes('genre'), skip: extra.some((e) => e.name === 'skip') });
    });
  });
  return out;
}
const typeLabel = (t) => (t === 'series' ? 'Séries' : t === 'movie' ? 'Films' : t);

function discover(root) {
  const cats = discoverCatalogs();
  if (!cats.length) return;
  let cur = cats.find((c) => c.key === state.settings.discoverCat) || cats[0];
  let genre = state.settings.discoverGenre || '';
  if (!cur.genres.includes(genre)) genre = cur.genreRequired ? cur.genres[0] : '';
  const grid = h('div', { class: 'grid grid-poster discover-grid' });
  const sub = h('p', { class: 'discover-sub muted' });
  const sentinel = h('div', { class: 'discover-more' });
  const genreDd = dropdown('Tous les genres',
    () => (cur.genreRequired ? [] : [{ value: '', label: 'Tous les genres' }]).concat(cur.genres.map((g) => ({ value: g, label: g }))),
    () => genre,
    (v) => { genre = v; setSetting('discoverGenre', v); load(true); },
    'Sélectionner un genre');
  const catDd = dropdown('Catalogue',
    () => cats.map((c) => ({ value: c.key, label: c.cat.name || c.cat.id, sub: `${c.addon.manifest.name} · ${typeLabel(c.cat.type)}` })),
    () => cur.key,
    (v) => {
      cur = cats.find((c) => c.key === v) || cats[0];
      setSetting('discoverCat', cur.key);
      if (!cur.genres.includes(genre)) genre = cur.genreRequired ? cur.genres[0] : '';
      genreDd.redraw();
      genreDd.hidden = !cur.genres.length;
      load(true);
    },
    'Sélectionner un catalogue');
  genreDd.hidden = !cur.genres.length;
  root.append(h('section', { class: 'discover' }, h('h2', { class: 'section-title' }, 'Découvrir'), h('div', { class: 'discover-filters' }, catDd, genreDd), sub, grid, sentinel));

  let items = [];
  let busy = false;
  let done = false;
  let token = 0;
  async function load(reset) {
    if (reset) {
      items = [];
      done = false;
      grid.replaceChildren();
      token++;
    }
    if (busy || done) return;
    busy = true;
    const my = token;
    sub.textContent = `${cur.addon.manifest.name} · ${typeLabel(cur.cat.type)}`;
    sentinel.replaceChildren(loader('', 'inline'));
    const metas = await fetchCatalog(cur.addon, cur.cat.type, cur.cat.id, { genre: genre || undefined, skip: items.length || undefined }).catch(() => []);
    busy = false;
    if (my !== token) return;
    const seen = new Set(items.map((m) => m.id));
    const fresh = metas.filter((m) => m && m.id && !seen.has(m.id)).map((m) => ({ ...m, type: m.type || cur.cat.type }));
    items.push(...fresh);
    grid.append(...fresh.map((m) => card(m, 'poster', { caption: m.releaseInfo ? String(m.releaseInfo) : ' ' })));
    if (!fresh.length || !cur.skip) done = true;
    sentinel.replaceChildren();
    if (!items.length) grid.append(h('p', { class: 'muted' }, 'Rien dans ce catalogue pour l’instant.'));
  }
  const obs = new IntersectionObserver((e) => e[0].isIntersecting && document.body.contains(sentinel) && load(false), { rootMargin: '600px' });
  obs.observe(sentinel);
  load(true);
}

export function renderSearch(root, query) {
  const q = query.get('q') || '';
  const withPeople = !!state.settings.tmdbKey.trim();
  const input = h('input', { class: 'search-input', type: 'search', placeholder: withPeople ? 'Films, séries, acteurs…' : 'Films, séries…', value: q, 'data-focus': '1', autocomplete: 'off' });
  const results = h('div', { class: 'rows' });
  const kb = keyboard(input);
  const kbToggle = h('button', { class: 'chip', 'data-focus': '1', onclick: () => kb.classList.toggle('auto-hide') }, '⌨ Clavier');
  const disc = h('div', { class: 'discover-slot' });
  root.append(h('div', { class: 'page page-pad search' }, h('h1', { class: 'page-title' }, 'Recherche'), h('div', { class: 'search-bar' }, icon('search'), input, kbToggle), kb, results, disc));
  discover(disc);
  // Manette : on commence sur le clavier virtuel ; sinon dans le champ de saisie
  setTimeout(() => (document.body.classList.contains('gamepad') ? kb.querySelector('button') : !document.body.classList.contains('mobile') ? input : null)?.focus(), 50);

  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      history.replaceState(null, '', '#/search?q=' + encodeURIComponent(input.value));
      run(input.value);
    }, 450);
  });

  let runId = 0;
  function run(text) {
    const id = ++runId;
    results.replaceChildren();
    const searching = text.trim().length >= 2;
    disc.hidden = searching;
    if (!searching) return;
    const cats = searchCatalogs();
    if (!cats.length && !withPeople) {
      results.append(emptyState('Aucun addon de recherche', 'Cinemeta permet de chercher des films et séries.'));
      return;
    }
    if (withPeople) {
      const slot = skeletonRow('Acteurs et réalisateurs', 'poster');
      results.append(slot);
      searchPeople(text).then((people) => {
        if (id !== runId) return;
        if (!people.length) return slot.remove();
        slot.replaceWith(h('section', { class: 'row people-row' },
          h('div', { class: 'row-head' }, h('h2', { class: 'row-title' }, 'Acteurs et réalisateurs')),
          h('div', { class: 'track' }, people.map((p) => h('a', { class: 'person-chip', href: `#/person/${p.id}`, 'data-focus': '1' },
            h('img', { src: p.photo, alt: '', loading: 'lazy' }), h('b', {}, p.name), p.known ? h('small', {}, p.known) : null)))));
      }).catch(() => slot.remove());
    }
    cats.forEach(({ addon, cat }) => {
      const title = `${cat.name || addon.manifest.name} · ${typeLabel(cat.type)}`;
      const slot = skeletonRow(title, 'poster');
      results.append(slot);
      fetchCatalog(addon, cat.type, cat.id, { search: text.trim() })
        .then((metas) => {
          if (id !== runId) return;
          if (!metas.length) return slot.remove();
          slot.replaceWith(row(title, metas, { style: 'poster' }));
        })
        .catch(() => slot.remove());
    });
  }
  run(q);
}

// Clavier virtuel pour la manette / télécommande (AZERTY)
function keyboard(input) {
  const rows = ['1234567890', 'azertyuiop', 'qsdfghjklm', "wxcvbn'-:."];
  const type = (fn) => {
    fn();
    input.dispatchEvent(new Event('input'));
  };
  const keys = [];
  rows.forEach((r) => [...r].forEach((c) => keys.push(h('button', { 'data-focus': '1', onclick: () => type(() => (input.value += c)) }, c))));
  keys.push(
    h('button', { class: 'wide', 'data-focus': '1', onclick: () => type(() => (input.value += ' ')) }, 'Espace'),
    h('button', { class: 'mid', 'data-focus': '1', onclick: () => type(() => (input.value = input.value.slice(0, -1))) }, '⌫ Effacer'),
    h('button', { class: 'mid', 'data-focus': '1', onclick: () => type(() => (input.value = '')) }, 'Tout effacer'),
    h('button', { class: 'wide', 'data-focus': '1', onclick: () => { const first = document.querySelector('.search .rows .card'); if (first) { first.focus(); first.scrollIntoView({ block: 'center' }); } } }, 'Résultats ↑')
  );
  return h('div', { class: 'vkb auto-hide' }, keys);
}

const SORTS = [
  { value: 'recent', label: 'Ajoutés récemment' },
  { value: 'old', label: 'Plus anciens ajoutés' },
  { value: 'az', label: 'Titre A–Z' },
  { value: 'za', label: 'Titre Z–A' },
];
const sorters = {
  recent: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
  old: (a, b) => (a.addedAt || 0) - (b.addedAt || 0),
  az: (a, b) => (a.name || '').localeCompare(b.name || '', 'fr'),
  za: (a, b) => (b.name || '').localeCompare(a.name || '', 'fr'),
};
const GROUPS = [['movie', 'Films'], ['series', 'Séries'], ['tv', 'Chaînes']];

export function renderLibrary(root) {
  const s = state.settings;
  const sort = s.libSort || 'recent';
  const view = s.libView || 'grid';
  const collapsed = s.libCollapsed || {};
  const sortDd = dropdown('Trier', () => SORTS, () => s.libSort || 'recent', (v) => { setSetting('libSort', v); redraw(); }, 'Trier ma liste');
  const viewBtn = h('button', { class: 'round ghost', 'data-focus': '1', 'aria-label': view === 'grid' ? 'Afficher en rangées' : 'Afficher en grille',
    onclick: () => { setSetting('libView', (s.libView || 'grid') === 'grid' ? 'row' : 'grid'); redraw(); } }, icon(view === 'grid' ? 'list' : 'movie'));
  const page = h('div', { class: 'page page-pad library' },
    h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, 'Ma liste'), viewBtn),
    h('div', { class: 'lib-tools' }, sortDd));
  root.append(page);
  function redraw() {
    root.replaceChildren();
    renderLibrary(root);
  }
  const cw = continueWatching();
  if (cw.length) {
    page.append(
      row('Reprendre', cw.map((p) => ({ id: p.id, type: p.type, name: p.name, poster: p.poster, background: p.background })), {
        style: 'landscape',
        cardExtra: (m) => {
          const p = cw.find((x) => x.id === m.id);
          return { progress: p.pos / p.dur, caption: p.season ? `S${p.season} · E${p.episode}` : null, href: detailPath(m) + '?resume=' + encodeURIComponent(p.videoId) };
        },
      })
    );
  }
  const items = Object.values(state.library);
  if (!items.length) {
    page.append(emptyState('Ta liste est vide', 'Ajoute des films et séries avec le bouton +, ou importe ta bibliothèque Stremio dans Réglages › Addons.',
      h('button', { class: 'btn', 'data-focus': '1', onclick: () => go('/') }, 'Parcourir')));
    return;
  }
  // Une section par type, repliable ; l'état ouvert/fermé est mémorisé
  GROUPS.forEach(([type, label]) => {
    const list = items.filter((m) => (m.type === type) || (type === 'movie' && !['series', 'tv'].includes(m.type))).sort(sorters[sort]);
    if (!list.length) return;
    const isClosed = !!collapsed[type];
    const body = view === 'grid'
      ? h('div', { class: 'grid grid-poster' }, list.map((m) => card(m, 'poster', { caption: m.releaseInfo ? String(m.releaseInfo) : ' ' })))
      : h('div', { class: 'track lib-track' }, list.map((m) => card(m, 'poster', { caption: m.releaseInfo ? String(m.releaseInfo) : ' ' })));
    body.hidden = isClosed;
    const head = h('button', { class: 'lib-head' + (isClosed ? ' closed' : ''), 'data-focus': '1', 'aria-expanded': String(!isClosed),
      onclick: () => {
        const c = { ...(state.settings.libCollapsed || {}) };
        c[type] = !c[type];
        setSetting('libCollapsed', c);
        body.hidden = c[type];
        head.classList.toggle('closed', c[type]);
        head.setAttribute('aria-expanded', String(!c[type]));
      } }, h('h2', { class: 'section-title' }, label, h('span', { class: 'muted lib-count' }, String(list.length))), icon('down'));
    page.append(h('section', { class: 'lib-group' }, head, body));
  });
}
