// Accueil (et pages Films / Séries) : header défilant + rangées de catalogues.
import { state, allCatalogs, continueWatching, enabledAddons, toggleLibrary } from '../store.js';
import { fetchCatalog, fetchMeta, backdropOf, logoOf } from '../stremio.js';
import { h, icon, row, card, skeletonRow, detailPath, trailerLayer, ytCommand, toast, emptyState, setFocusHandler, isMobile } from '../ui.js';
import { getTrailer, getLocalInfo } from '../trailers.js';
import { loader } from '../brand.js';

const TYPE_LABEL = { movie: 'Films', series: 'Séries', anime: 'Anime', tv: 'TV', channel: 'Chaînes' };

export function catalogTitle(c) {
  const name = c.cat.name || c.cat.id;
  const type = TYPE_LABEL[c.cat.type] || c.cat.type;
  return name.toLowerCase().includes(type.toLowerCase()) ? name : `${name} · ${type}`;
}

export function renderHome(root, { type } = {}) {
  const cats = allCatalogs().filter((c) => c.enabled && (!type || c.cat.type === type));
  const page = h('div', { class: 'page home' });
  root.append(page);

  if (!enabledAddons().length || !cats.length) {
    page.append(
      h('div', { class: 'page-pad' },
        emptyState('Aucun catalogue', 'Ajoute des addons (Cinemeta, AIOStreams, TvVoo…) ou active des catalogues dans les réglages.',
          h('a', { class: 'btn primary', href: '#/settings/addons', 'data-focus': '1' }, icon('puzzle'), 'Gérer les addons'))
      )
    );
    return;
  }

  // Header
  const backdropMode = state.settings.previewMode === 'backdrop' && !isMobile();
  const showHero = state.settings.hero || backdropMode;
  const heroSlot = h('div', { class: 'hero-slot' });
  if (backdropMode) page.classList.add('mode-backdrop');
  if (showHero) page.append(heroSlot);
  else page.classList.add('no-hero');

  const rows = h('div', { class: 'rows' });
  page.append(rows);

  // Reprendre la lecture
  const cw = continueWatching().filter((p) => !type || p.type === type);
  if (cw.length) {
    rows.append(
      row('Reprendre', cw.map((p) => ({ id: p.id, type: p.type, name: p.name, poster: p.poster, background: p.background })), {
        style: 'landscape',
        cardExtra: (m) => {
          const p = cw.find((x) => x.id === m.id);
          return { progress: p.pos / p.dur, caption: p.season ? `S${p.season} · E${p.episode}` : null, href: detailPath(m) + '?resume=' + encodeURIComponent(p.videoId) };
        },
      })
    );
  }

  const heroPool = [];
  let heroStarted = false;
  const heroCats = cats.filter((c) => c.hero);
  const heroSource = heroCats.length ? heroCats : cats.slice(0, 1);

  cats.forEach((c) => {
    const style = c.style || state.settings.cardStyle;
    const title = catalogTitle(c);
    const slot = skeletonRow(title, style);
    slot.querySelector('.row-head').append(loader('', 'tiny'));
    rows.append(slot);
    fetchCatalog(c.addon, c.cat.type, c.cat.id)
      .then((metas) => {
        if (!metas.length) return slot.remove();
        const r = row(title, metas.slice(0, 20), { style, moreHref: `/catalog/${encodeURIComponent(c.key)}` });
        slot.replaceWith(r);
        if (heroSource.includes(c)) {
          heroPool.push(...metas.filter((m) => m.poster || m.background).slice(0, 8));
          if (showHero && !heroStarted && heroPool.length) {
            heroStarted = true;
            setTimeout(() => hero(heroSlot, heroPool), 50);
          }
        }
      })
      .catch((e) => {
        console.warn('catalog', c.key, e);
        slot.replaceWith(h('section', { class: 'row row-error' }, h('div', { class: 'row-head' }, h('h2', {}, title)), h('p', { class: 'muted' }, `Catalogue indisponible (${e.message}).`)));
      });
  });
}

// Header façon Netflix : fond, logo, résumé, bande-annonce en fond, rotation automatique.
// En mode « fond plein écran », il suit aussi la tuile sélectionnée au clavier / à la manette.
function hero(slot, pool) {
  const backdropMode = state.settings.previewMode === 'backdrop' && !isMobile();
  let idx = 0;
  let timer = null;
  let trailerTimer = null;
  let token = 0;
  let controlled = false; // l'utilisateur a pris la main : plus de rotation automatique
  let muted = state.settings.trailerMuted || isMobile(); // sur téléphone, le son auto est bloqué
  const items = pool.slice(0, 8);

  const el = h('section', { class: 'hero' + (backdropMode ? ' hero-backdrop' : '') });
  slot.replaceChildren(el);

  const dots = h('div', { class: 'hero-dots' }, items.map((_, i) => h('button', { class: 'dot', tabindex: '-1', 'aria-label': `Titre ${i + 1}`, onclick: () => { controlled = false; showIndex(i); } })));

  function showIndex(i) {
    idx = (i + items.length) % items.length;
    show(items[idx], false);
  }

  async function show(meta, focused) {
    const my = ++token;
    muted = state.settings.trailerMuted || isMobile(); // chaque extrait repart avec le son réglé
    clearTimeout(timer);
    clearTimeout(trailerTimer);
    const bg = h('div', { class: 'hero-bg' }, h('img', { src: backdropOf(meta), alt: '' }));
    const logo = logoOf(meta);
    const titleEl = logo
      ? h('img', { class: 'hero-logo', src: logo, alt: meta.name, onerror: (e) => e.target.replaceWith(h('h1', { class: 'hero-title' }, meta.name)) })
      : h('h1', { class: 'hero-title' }, meta.name);
    const lib = !!state.library[meta.id];
    const desc = h('p', { class: 'hero-desc' }, meta.description || '');
    const genres = h('span', { class: 'muted' }, meta.genres ? meta.genres.slice(0, 3).join(' • ') : '');
    const langBadge = h('span', { class: 'pill accent', hidden: true }, 'VF');
    const muteBtn = h('button', { class: 'round ghost hero-mute', 'data-focus': focused ? null : '1', title: 'Son (M)', hidden: true }, icon(muted ? 'volumeOff' : 'volumeOn'));
    const actions = focused
      ? h('div', { class: 'hero-hint muted small' }, 'Entrée : ouvrir la fiche · M : son · F : plein écran')
      : h('div', { class: 'hero-actions' },
          h('a', { class: 'btn primary', href: '#' + detailPath(meta) + '?play=1', 'data-focus': '1' }, icon('play'), 'Lecture'),
          h('a', { class: 'btn', href: '#' + detailPath(meta) + '?info=1', 'data-focus': '1' }, icon('info'), 'Plus d’infos'),
          h('button', {
            class: 'round ghost', 'data-focus': '1', title: 'Ma liste',
            onclick: (e) => {
              const now = toggleLibrary(meta);
              e.currentTarget.replaceChildren(icon(now ? 'check' : 'plus'));
              toast(now ? 'Ajouté à Ma liste' : 'Retiré de Ma liste');
            },
          }, icon(lib ? 'check' : 'plus')),
          muteBtn
        );
    const content = h('div', { class: 'hero-content' },
      titleEl,
      h('div', { class: 'hero-meta' },
        meta.imdbRating ? h('span', { class: 'rating' }, icon('star'), meta.imdbRating) : null,
        meta.releaseInfo ? h('span', {}, meta.releaseInfo) : null,
        h('span', { class: 'pill' }, meta.type === 'series' ? 'Série' : 'Film'),
        langBadge,
        genres
      ),
      desc,
      actions
    );
    el.classList.remove('trailer-on');
    el.replaceChildren(...[bg, h('div', { class: 'hero-shade' }), content, focused ? null : dots].filter(Boolean));
    [...dots.children].forEach((d, j) => d.classList.toggle('active', !focused && j === idx));

    // Résumé et genres : version française (TMDB) si possible, sinon ceux de l'addon
    getLocalInfo(meta).then((fr) => {
      if (!fr || my !== token) return;
      if (fr.overview) desc.textContent = fr.overview;
      if (fr.genres && fr.genres.length) genres.textContent = fr.genres.slice(0, 3).join(' • ');
    });
    if (!meta.description || !meta.genres) {
      fetchMeta(enabledAddons(), meta.type, meta.id).then((full) => {
        if (!full || my !== token) return;
        if (!desc.textContent && full.description) desc.textContent = full.description;
        if (!genres.textContent && full.genres) genres.textContent = full.genres.slice(0, 3).join(' • ');
      });
    }

    const interval = Math.max(4, state.settings.heroInterval) * 1000;
    const scheduleNext = (ms) => {
      if (!controlled && items.length > 1) timer = setTimeout(() => showIndex(idx + 1), ms);
    };

    const wantTrailer = focused ? state.settings.focusTrailer : state.settings.heroTrailer;
    if (!wantTrailer) return scheduleNext(interval);

    // En navigation, on attend que la sélection se pose avant de charger la bande-annonce
    const delay = focused ? Math.max(0, state.settings.trailerDelay * 1000 - 250) : 0;
    trailerTimer = setTimeout(async () => {
      const tr = await getTrailer(meta).catch(() => null);
      if (my !== token || !document.body.contains(el)) return;
      if (!tr) return scheduleNext(interval);
      langBadge.hidden = tr.lang !== 'fr';
      const iframe = trailerLayer(tr.ytId, { muted, start: tr.lang === 'fr' ? 0 : 8 });
      bg.append(iframe);
      muteBtn.hidden = false;
      const toggleMute = () => {
        muted = !muted;
        ytCommand(iframe, muted ? 'mute' : 'unMute');
        muteBtn.replaceChildren(icon(muted ? 'volumeOff' : 'volumeOn'));
      };
      muteBtn.onclick = toggleMute;
      el.__toggleMute = toggleMute;
      setTimeout(() => my === token && el.classList.add('trailer-on'), 4000);
      scheduleNext(interval + 2500); // + temps de démarrage du lecteur
    }, delay);
  }

  // Reprise du défilement automatique quand on quitte les tuiles
  let resumeTimer = null;
  const resumeSoon = () => {
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      const a = document.activeElement;
      const onCard = a && a.classList && a.classList.contains('card') && a.closest('.home');
      const hoverRows = document.querySelector('.home .rows:hover');
      if (controlled && !onCard && !hoverRows && document.body.contains(el)) {
        controlled = false;
        showIndex(idx);
      }
    }, 3500);
  };
  const onFocusIn = (e) => {
    if (!(e.target.classList && e.target.classList.contains('card'))) resumeSoon();
  };
  const rowsEl = document.querySelector('.home .rows');

  if (backdropMode) {
    setFocusHandler((meta) => {
      clearTimeout(resumeTimer);
      controlled = true;
      show(meta, true);
    });
    document.addEventListener('focusin', onFocusIn);
    rowsEl && rowsEl.addEventListener('mouseleave', resumeSoon);
  }
  showIndex(0);

  const onKey = (e) => {
    if ((e.key === 'm' || e.key === 'M') && el.__toggleMute && !e.target.closest('input,textarea')) el.__toggleMute();
  };
  document.addEventListener('keydown', onKey);

  // Arrête tout quand on quitte la page
  const obs = new MutationObserver(() => {
    if (!document.body.contains(el)) {
      clearTimeout(timer);
      clearTimeout(trailerTimer);
      token++;
      setFocusHandler(null);
      clearTimeout(resumeTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKey);
      obs.disconnect();
    }
  });
  obs.observe(document.getElementById('view'), { childList: true });
}

// Page « Tout voir » d'un catalogue, avec chargement progressif
export function renderCatalog(root, key) {
  const c = allCatalogs().find((x) => x.key === key);
  if (!c) return root.append(h('div', { class: 'page-pad' }, emptyState('Catalogue introuvable', null, h('a', { class: 'btn', href: '#/' }, 'Accueil'))));
  const style = c.style === 'landscape' ? 'landscape' : 'poster';
  const grid = h('div', { class: `grid grid-${style}` });
  const more = h('div', { class: 'loader' }, loader('', 'inline'));
  root.append(h('div', { class: 'page page-pad' }, h('h1', { class: 'page-title' }, catalogTitle(c)), grid, more));

  let skip = 0;
  let loading = false;
  let done = false;
  const supportsSkip = (c.cat.extra || []).some((e) => e.name === 'skip') || (c.cat.extraSupported || []).includes('skip');
  async function load() {
    if (loading || done) return;
    loading = true;
    try {
      const metas = await fetchCatalog(c.addon, c.cat.type, c.cat.id, skip ? { skip } : undefined);
      metas.forEach((m) => grid.append(card(m, style)));
      skip += metas.length;
      if (!metas.length || !supportsSkip) done = true;
    } catch (e) {
      done = true;
      more.textContent = 'Erreur : ' + e.message;
    }
    loading = false;
    if (done && !more.textContent.startsWith('Erreur')) more.remove();
  }
  load();
  const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && load(), { rootMargin: '800px' });
  io.observe(more);
}

