// Recherche (catalogues qui acceptent « search ») et Ma liste.
import { state, enabledAddons, continueWatching } from '../store.js';
import { fetchCatalog } from '../stremio.js';
import { h, icon, row, card, skeletonRow, emptyState, go, detailPath } from '../ui.js';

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

export function renderSearch(root, query) {
  const q = query.get('q') || '';
  const input = h('input', { class: 'search-input', type: 'search', placeholder: 'Titre, acteur, série…', value: q, 'data-focus': '1', autocomplete: 'off' });
  const results = h('div', { class: 'rows' });
  const kb = keyboard(input);
  const kbToggle = h('button', { class: 'chip', 'data-focus': '1', onclick: () => kb.classList.toggle('auto-hide') }, '⌨ Clavier');
  root.append(h('div', { class: 'page page-pad search' }, h('div', { class: 'search-bar' }, icon('search'), input, kbToggle), kb, results));
  // Manette : on commence sur le clavier virtuel ; sinon dans le champ de saisie
  setTimeout(() => (document.body.classList.contains('gamepad') ? kb.querySelector('button') : input).focus(), 50);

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
    if (text.trim().length < 2) {
      results.append(emptyState('Recherche', 'Tape au moins deux lettres.'));
      return;
    }
    const cats = searchCatalogs();
    if (!cats.length) {
      results.append(emptyState('Aucun addon de recherche', 'Cinemeta permet de chercher des films et séries.'));
      return;
    }
    cats.forEach(({ addon, cat }) => {
      const title = `${cat.name || addon.manifest.name} · ${cat.type === 'series' ? 'Séries' : cat.type === 'movie' ? 'Films' : cat.type}`;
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

export function renderLibrary(root) {
  const page = h('div', { class: 'page page-pad' }, h('h1', { class: 'page-title' }, 'Ma liste'));
  root.append(page);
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
  const items = Object.values(state.library).sort((a, b) => b.addedAt - a.addedAt);
  if (!items.length) {
    page.append(emptyState('Ta liste est vide', 'Ajoute des films et séries avec le bouton +.', h('button', { class: 'btn', onclick: () => go('/') }, 'Parcourir')));
    return;
  }
  const grid = h('div', { class: 'grid grid-poster' }, items.map((m) => card(m, 'poster')));
  page.append(h('h2', { class: 'section-title' }, `Films et séries (${items.length})`), grid);
}
