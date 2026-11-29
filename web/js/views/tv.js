// Onglet TV : chaînes des addons de type « tv » (TvVoo…), avec choix des chaînes conservées
import { state, setSetting } from '../store.js';
import { fetchCatalog } from '../stremio.js';
import { h, icon, go, detailPath, emptyState, toast, sheet } from '../ui.js';
import { loader } from '../brand.js';

// Liste des groupes de chaînes : un par catalogue, ou un par option de genre si le catalogue l'exige (pays, bouquet…)
function tvSources() {
  const out = [];
  state.addons.forEach((addon) => {
    if (!addon.enabled) return;
    (addon.manifest.catalogs || []).forEach((cat) => {
      if (cat.type !== 'tv' && cat.type !== 'channel') return;
      const extra = cat.extra || [];
      const required = (cat.extraRequired || []).concat(extra.filter((e) => e.isRequired).map((e) => e.name));
      if (!required.length) return out.push({ addon, cat, name: cat.name || cat.id, extra: {} });
      if (required.length === 1 && required[0] === 'genre') {
        const g = extra.find((e) => e.name === 'genre');
        (g && g.options || []).forEach((opt) => out.push({ addon, cat, name: `${cat.name || cat.id} · ${opt}`, extra: { genre: opt } }));
      }
    });
  });
  return out;
}

async function fetchAll(src) {
  const all = [];
  const seen = new Set();
  for (let page = 0; page < 12; page++) {
    const metas = await fetchCatalog(src.addon, src.cat.type, src.cat.id, { ...src.extra, skip: page ? all.length : undefined }).catch(() => []);
    const fresh = metas.filter((m) => m && m.id && !seen.has(m.id));
    fresh.forEach((m) => seen.add(m.id));
    all.push(...fresh);
    if (fresh.length < 20) break;
  }
  return all.map((m) => ({ ...m, type: m.type || src.cat.type }));
}

export function isChannelHidden(id) {
  return !!(state.settings.tvHidden || {})[id];
}

export function renderTv(root, query = new URLSearchParams()) {
  const sources = tvSources();
  const page = h('div', { class: 'page page-pad tv-page' });
  root.append(page);
  if (!sources.length) {
    page.append(emptyState('Aucune chaîne', 'Ajoute un addon de chaînes télé (TvVoo…) pour remplir cet onglet.',
      h('a', { class: 'btn primary', href: '#/settings/addons', 'data-focus': '1' }, icon('puzzle'), 'Gérer les addons')));
    return;
  }
  let edit = query.get?.('edit') === '1';
  let filter = '';
  const groups = sources.map((s) => ({ ...s, items: null, el: h('section', { class: 'tv-group' }) }));

  const count = h('span', { class: 'muted small tv-count' });
  const search = h('input', { type: 'search', class: 'tv-search', placeholder: 'Filtrer les chaînes…', 'data-focus': '1', oninput: (e) => { filter = e.target.value.trim().toLowerCase(); drawAll(); } });
  const editBtn = h('button', { class: 'btn', 'data-focus': '1', onclick: () => { edit = !edit; drawHead(); drawAll(); if (edit) window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  const bulk = (hide) => {
    const hidden = { ...(state.settings.tvHidden || {}) };
    groups.forEach((g) => (g.items || []).filter(match).forEach((m) => (hide ? (hidden[m.id] = 1) : delete hidden[m.id])));
    setSetting('tvHidden', hidden);
    drawAll();
  };
  const tools = h('div', { class: 'tv-tools' });
  const head = h('div', { class: 'tv-head' }, h('div', {}, h('h1', { class: 'page-title' }, 'TV'), count), tools);
  const SORTS = [{ value: 'addon', label: 'Ordre de l’addon' }, { value: 'az', label: 'Ordre alphabétique (A–Z)' }, { value: 'za', label: 'Ordre alphabétique (Z–A)' }];
  const sortBtn = h('button', { class: 'btn ghost', 'data-focus': '1', onclick: () => sheet({ title: 'Trier les chaînes', options: SORTS, value: state.settings.tvSort || 'addon', onPick: (v) => { setSetting('tvSort', v); drawAll(); } }) }, icon('list'), ' Trier');
  const viewBtn = h('button', { class: 'btn ghost', 'data-focus': '1', onclick: () => displaySheet() }, icon('gear'), ' Affichage');
  const bottom = h('div', { class: 'tv-bottom' }, editBtn, sortBtn, viewBtn);
  page.append(head, ...groups.map((g) => g.el), bottom);
  const applyLook = () => {
    page.classList.toggle('tv-nolabels', state.settings.tvLabels === false);
    page.classList.toggle('tv-big', !!state.settings.tvBig);
    page.classList.toggle('tv-plain', !!state.settings.tvPlain);
  };
  applyLook();
  function displaySheet() {
    const line = (key, label, hint, invert) => {
      const input = h('input', { type: 'checkbox', checked: invert ? state.settings[key] === false : !!state.settings[key], onchange: (e) => { setSetting(key, invert ? !e.target.checked : e.target.checked); applyLook(); } });
      return h('label', { class: 'field switch-field', 'data-focus': '1', tabindex: '0', onkeydown: (e) => e.key === 'Enter' && input.click() },
        h('div', { class: 'field-label' }, h('span', {}, label), hint ? h('small', { class: 'muted' }, hint) : null), h('span', { class: 'switch' }, input, h('i')));
    };
    sheet({ title: 'Affichage des chaînes', content: h('div', { class: 'tv-display' },
      line('tvLabels', 'Logos seuls', 'Masque le nom sous chaque logo', true),
      line('tvBig', 'Grands logos', 'Moins de chaînes par ligne, logos plus gros'),
      line('tvPlain', 'Sans fond', 'Logo seul, sans carte derrière ; il s’éclaire comme un bouton à la sélection')) });
  }

  function drawHead() {
    editBtn.replaceChildren(edit ? icon('check') : icon('list'), edit ? ' Terminé' : ' Choisir les chaînes');
    editBtn.classList.toggle('primary', edit);
    tools.replaceChildren(...[
      edit ? search : null,
      edit ? h('button', { class: 'btn ghost', 'data-focus': '1', onclick: () => bulk(false) }, 'Tout garder') : null,
      edit ? h('button', { class: 'btn ghost', 'data-focus': '1', onclick: () => bulk(true) }, 'Tout retirer') : null,
      edit ? h('button', { class: 'btn primary', 'data-focus': '1', onclick: () => { edit = false; drawHead(); drawAll(); } }, icon('check'), ' Terminé') : null,
    ].filter(Boolean));
    page.classList.toggle('editing', edit);
  }
  const match = (m) => !filter || (m.name || '').toLowerCase().includes(filter);

  function updateCount() {
    const all = groups.flatMap((g) => g.items || []);
    const kept = all.filter((m) => !isChannelHidden(m.id)).length;
    count.textContent = all.length ? `${kept} chaîne${kept > 1 ? 's' : ''} conservée${kept > 1 ? 's' : ''} sur ${all.length}` : '';
  }

  function tile(m, g) {
    const hidden = isChannelHidden(m.id);
    const img = m.logo || m.poster;
    const el = h('a', {
      class: 'tv-tile' + (hidden ? ' off' : ''), href: '#' + detailPath(m), 'data-focus': '1', title: m.name,
      onclick: (e) => {
        if (!edit) return;
        e.preventDefault();
        const map = { ...(state.settings.tvHidden || {}) };
        if (map[m.id]) delete map[m.id]; else map[m.id] = 1;
        setSetting('tvHidden', map);
        el.classList.toggle('off', !!map[m.id]);
        updateCount();
        drawGroupCount(g);
      },
    },
      h('div', { class: 'tv-logo' }, img ? h('img', { src: img, alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }) : null, h('span', { class: 'tv-initial' }, (m.name || '?').slice(0, 2))),
      h('span', { class: 'tv-name' }, m.name || m.id),
      h('i', { class: 'tv-check' }, icon('check'))
    );
    return el;
  }

  function drawGroupCount(g) {
    const c = g.el.querySelector('.tv-gcount');
    if (c && g.items) c.textContent = `${g.items.filter((m) => !isChannelHidden(m.id)).length}/${g.items.length}`;
  }

  function drawGroup(g) {
    const title = h('div', { class: 'row-head' }, h('h2', { class: 'row-title' }, g.name), h('span', { class: 'muted small tv-gcount' }));
    if (!g.items) return g.el.replaceChildren(title, loader('', 'inline'));
    const srt = state.settings.tvSort || 'addon';
    const list = g.items.filter((m) => match(m) && (edit || !isChannelHidden(m.id)));
    if (srt !== 'addon') list.sort((a, b) => (srt === 'az' ? 1 : -1) * (a.name || '').localeCompare(b.name || '', 'fr'));
    if (!list.length && !edit) return g.el.replaceChildren();
    g.el.replaceChildren(title, list.length ? h('div', { class: 'tv-grid' }, list.map((m) => tile(m, g))) : h('p', { class: 'muted small' }, 'Aucune chaîne'));
    drawGroupCount(g);
  }
  function drawAll() {
    groups.forEach(drawGroup);
    updateCount();
    if (!edit && groups.every((g) => g.items) && !groups.some((g) => g.items.some((m) => !isChannelHidden(m.id)))) {
      page.querySelector('.tv-empty') || page.append(h('p', { class: 'muted tv-empty' }, 'Toutes les chaînes sont retirées. Appuie sur « Choisir les chaînes » pour en garder.'));
    } else page.querySelector('.tv-empty')?.remove();
  }

  drawHead();
  drawAll();
  groups.forEach((g) => fetchAll(g).then((items) => {
    g.items = items;
    if (!document.body.contains(page)) return;
    drawGroup(g);
    drawAll();
  }));
}
