// Page acteur : photo, biographie, filmographie (TMDB)
import { state } from '../store.js';
import { getPerson } from '../trailers.js';
import { h, card, emptyState, go } from '../ui.js';
import { loader } from '../brand.js';

export async function renderPerson(root, id) {
  const page = h('div', { class: 'page page-pad person-page' }, loader('', 'center'));
  root.append(page);
  if (!state.settings.tmdbKey) {
    page.replaceChildren(emptyState('Clé TMDB nécessaire', 'La fiche des acteurs et leur filmographie viennent de TMDB. Ajoute ta clé dans Réglages › Accueil & menu.', h('a', { class: 'btn primary', href: '#/settings/home', 'data-focus': '1' }, 'Ajouter ma clé')));
    return;
  }
  let p;
  try {
    p = await getPerson(id);
  } catch (e) {
    p = null;
  }
  if (!document.body.contains(page)) return;
  if (!p) return page.replaceChildren(emptyState('Acteur introuvable', null, h('button', { class: 'btn', onclick: () => history.back() }, 'Retour')));

  let sort = 'recent';
  const grid = h('div', { class: 'grid grid-poster' });
  const draw = () => {
    const list = [...p.credits].sort((a, b) => (sort === 'recent' ? (b.date || '0').localeCompare(a.date || '0') : b.votes - a.votes));
    const now = new Date().toISOString().slice(0, 10);
    grid.replaceChildren(...list.map((m) => card(m, 'poster', { caption: [m.releaseInfo && m.date > now ? 'À venir' : m.releaseInfo, m.character].filter(Boolean).join(' · ') })));
  };
  const tabs = h('div', { class: 'season-tabs' },
    [['recent', 'Plus récents'], ['popular', 'Plus connus']].map(([k, l]) => h('button', { class: 'chip' + (k === sort ? ' active' : ''), 'data-focus': '1', onclick: (e) => { sort = k; [...tabs.children].forEach((b) => b.classList.toggle('active', b === e.currentTarget)); draw(); } }, l))
  );
  const age = p.birthday ? Math.floor((new Date(p.deathday || Date.now()) - new Date(p.birthday)) / 31557600000) : null;
  const bio = h('p', { class: 'person-bio' }, p.bio || 'Pas de biographie disponible.');
  page.replaceChildren(
    h('div', { class: 'person-head' },
      p.photo ? h('img', { class: 'person-big', src: p.photo, alt: '' }) : null,
      h('div', { class: 'person-info' },
        h('h1', { class: 'page-title' }, p.name),
        h('div', { class: 'hero-meta' },
          p.dept ? h('span', { class: 'pill' }, p.dept === 'Acting' ? 'Acteur·rice' : p.dept) : null,
          age ? h('span', {}, `${age} ans`) : null,
          p.place ? h('span', { class: 'muted' }, p.place) : null
        ),
        bio,
        p.bio && p.bio.length > 420 ? h('button', { class: 'btn small', 'data-focus': '1', onclick: (e) => { bio.classList.toggle('open'); e.currentTarget.textContent = bio.classList.contains('open') ? 'Réduire' : 'Lire la suite'; } }, 'Lire la suite') : null
      )
    ),
    h('section', { class: 'detail-section' }, h('h2', {}, `Filmographie (${p.credits.length})`), tabs, grid)
  );
  draw();
}

export { go };
