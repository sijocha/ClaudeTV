// Accueil (et pages Films / Séries) : header défilant + rangées de catalogues.
import { state, allCatalogs, continueWatching, enabledAddons, toggleLibrary } from '../store.js';
import { fetchCatalog, fetchMeta, backdropOf, logoOf, trailerId } from '../stremio.js';
import { h, icon, row, card, skeletonRow, detailPath, trailerLayer, ytCommand, toast, emptyState } from '../ui.js';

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
  const heroSlot = h('div', { class: 'hero-slot' });
  if (state.settings.hero) page.append(heroSlot);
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
    rows.append(slot);
    fetchCatalog(c.addon, c.cat.type, c.cat.id)
      .then((metas) => {
        if (!metas.length) return slot.remove();
        const r = row(title, metas.slice(0, style === 'wall' ? 18 : 30), { style, moreHref: `/catalog/${encodeURIComponent(c.key)}` });
        slot.replaceWith(r);
        if (heroSource.includes(c)) {
          heroPool.push(...metas.filter((m) => m.poster || m.background).slice(0, 8));
          if (state.settings.hero && !heroStarted && heroPool.length) {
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
function hero(slot, pool) {
  let idx = 0;
  let timer = null;
  let muted = state.settings.trailerMuted;
  const items = pool.slice(0, 8);

  const el = h('section', { class: 'hero' });
  slot.replaceChildren(el);

  const dots = h('div', { class: 'hero-dots' }, items.map((_, i) => h('button', { class: 'dot', tabindex: '-1', 'aria-label': `Titre ${i + 1}`, onclick: () => show(i, true) })));

  async function show(i, manual) {
    idx = (i + items.length) % items.length;
    clearTimeout(timer);
    const meta = items[idx];
    const bg = h('div', { class: 'hero-bg' }, h('img', { src: backdropOf(meta), alt: '' }));
    const logo = logoOf(meta);
    const titleEl = logo
      ? h('img', { class: 'hero-logo', src: logo, alt: meta.name, onerror: (e) => e.target.replaceWith(h('h1', { class: 'hero-title' }, meta.name)) })
      : h('h1', { class: 'hero-title' }, meta.name);
    const lib = !!state.library[meta.id];
    const desc = h('p', { class: 'hero-desc' }, meta.description || '');
    const muteBtn = h('button', { class: 'round ghost hero-mute', 'data-focus': '1', title: 'Son', hidden: true }, icon(muted ? 'volumeOff' : 'volumeOn'));
    const content = h('div', { class: 'hero-content' },
      titleEl,
      h('div', { class: 'hero-meta' },
        meta.imdbRating ? h('span', { class: 'rating' }, icon('star'), meta.imdbRating) : null,
        meta.releaseInfo ? h('span', {}, meta.releaseInfo) : null,
        meta.type === 'series' ? h('span', { class: 'pill' }, 'Série') : h('span', { class: 'pill' }, 'Film'),
        meta.genres ? h('span', { class: 'muted' }, meta.genres.slice(0, 3).join(' • ')) : null
      ),
      desc,
      h('div', { class: 'hero-actions' },
        h('a', { class: 'btn primary', href: '#' + detailPath(meta) + '?play=1', 'data-focus': '1' }, icon('play'), 'Lecture'),
        h('a', { class: 'btn', href: '#' + detailPath(meta), 'data-focus': '1' }, icon('info'), 'Plus d’infos'),
        h('button', {
          class: 'round ghost', 'data-focus': '1', title: 'Ma liste',
          onclick: (e) => {
            const now = toggleLibrary(meta);
            e.currentTarget.replaceChildren(icon(now ? 'check' : 'plus'));
            toast(now ? 'Ajouté à Ma liste' : 'Retiré de Ma liste');
          },
        }, icon(lib ? 'check' : 'plus')),
        muteBtn
      )
    );
    el.replaceChildren(bg, h('div', { class: 'hero-shade' }), content, dots);
    [...dots.children].forEach((d, j) => d.classList.toggle('active', j === idx));

    const next = () => show(idx + 1);
    const interval = Math.max(4, state.settings.heroInterval) * 1000;

    if (state.settings.heroTrailer) {
      let full = meta;
      let yt = trailerId(meta);
      if (!yt || !meta.description) {
        full = (await fetchMeta(enabledAddons(), meta.type, meta.id).catch(() => null)) || meta;
        yt = trailerId(full);
        if (items[idx] !== meta) return; // l'utilisateur a changé entre-temps
        if (!desc.textContent && full.description) desc.textContent = full.description;
      }
      if (yt) {
        const iframe = trailerLayer(yt, { muted, start: 10 });
        bg.append(iframe);
        muteBtn.hidden = false;
        muteBtn.onclick = () => {
          muted = !muted;
          ytCommand(iframe, muted ? 'mute' : 'unMute');
          muteBtn.replaceChildren(icon(muted ? 'volumeOff' : 'volumeOn'));
        };
        setTimeout(() => el.classList.add('trailer-on'), 4000);
        // Laisse la bande-annonce tourner un moment avant de passer au suivant
        timer = setTimeout(next, Math.max(interval, 45000));
        return;
      }
    } else if (!meta.description) {
      fetchMeta(enabledAddons(), meta.type, meta.id).then((full) => {
        if (full && items[idx] === meta && full.description) desc.textContent = full.description;
      });
    }
    el.classList.remove('trailer-on');
    if (items.length > 1) timer = setTimeout(next, interval);
  }

  show(0);
  // Arrête tout quand on quitte la page
  const obs = new MutationObserver(() => {
    if (!document.body.contains(el)) {
      clearTimeout(timer);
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
  const more = h('div', { class: 'loader' }, 'Chargement…');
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

