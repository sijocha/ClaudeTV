// Accueil (et pages Films / Séries) : header défilant + rangées de catalogues.
import { state, allCatalogs, continueWatching, enabledAddons, toggleLibrary } from '../store.js';
import { fetchCatalog, fetchMeta, backdropOf, logoOf } from '../stremio.js';
import { h, icon, row, card, skeletonRow, detailPath, trailerLayer, ytCommand, toast, emptyState, setFocusHandler, isMobile } from '../ui.js';
import { getTrailer, getLocalInfo } from '../trailers.js';
import { loader, appReady } from '../brand.js';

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
    appReady();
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
  const mobileHero = isMobile() && state.settings.hero;
  if (backdropMode) page.classList.add('mode-backdrop');
  if (mobileHero) page.classList.add('mode-mobile-hero');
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
      .then((metas) => (c.cat.type === 'tv' ? metas.filter((m) => !(state.settings.tvHidden || {})[m.id]) : metas))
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
      })
      .finally(appReady); // la première rangée chargée libère l'animation de démarrage
  });
}

// Header façon Netflix : fond, logo, résumé, bande-annonce en fond, rotation automatique.
// En mode « fond plein écran », il suit aussi la tuile sélectionnée au clavier / à la manette.
function hero(slot, pool) {
  const backdropMode = state.settings.previewMode === 'backdrop' && !isMobile();
  const mobile = isMobile();
  let current = null; // titre affiché
  let idx = 0;
  let timer = null;
  let trailerTimer = null;
  let token = 0;
  let controlled = false; // l'utilisateur a pris la main : plus de rotation automatique
  let muted = state.settings.trailerMuted; // sur téléphone, le son démarre dès le premier toucher
  const items = pool.slice(0, 8);

  const el = h('section', { class: 'hero' + (backdropMode ? ' hero-backdrop' : '') + (mobile ? ' hero-mobile' : '') });
  slot.replaceChildren(el);

  const dots = h('div', { class: 'hero-dots' }, items.map((_, i) => h('button', { class: 'dot', tabindex: '-1', 'aria-label': `Titre ${i + 1}`, onclick: () => { controlled = false; showIndex(i); } })));

  function showIndex(i) {
    idx = (i + items.length) % items.length;
    if (current === items[idx]) current = null;
    show(items[idx], false);
  }

  async function show(meta, focused) {
    if (current === meta && document.body.contains(el) && el.firstChild) return;
    current = meta;
    const my = ++token;
    muted = state.settings.trailerMuted; // chaque extrait repart avec le son réglé
    clearTimeout(timer);
    clearTimeout(trailerTimer);
    const bg = h('div', { class: 'hero-bg' }, h('img', { src: backdropOf(meta), alt: '' }));
    const logo = logoOf(meta);
    const titleEl = logo
      ? h('img', { class: 'hero-logo', src: logo, alt: meta.name, onerror: (e) => e.target.replaceWith(h('h1', { class: 'hero-title' }, meta.name)) })
      : h('h1', { class: 'hero-title' }, meta.name);
    const lib = !!state.library[meta.id];
    // Téléphone : description courte (3 lignes) ; un toucher l'ouvre en entier, un autre la referme
    const desc = h('p', { class: 'hero-desc', onclick: mobile ? () => desc.classList.toggle('open') : null }, meta.description || '');
    const genres = h('span', { class: 'muted' }, meta.genres ? meta.genres.slice(0, 3).join(' • ') : '');
    const langBadge = h('span', { class: 'pill accent', hidden: true }, 'VF');
    const muteBtn = h('button', { class: 'round ghost hero-mute', 'data-focus': focused ? null : '1', title: 'Son (M)', hidden: true }, icon(muted ? 'volumeOff' : 'volumeOn'));
    const actions = focused && !mobile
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
    el.replaceChildren(...[bg, h('div', { class: 'hero-shade' }), content, focused && !mobile ? null : dots].filter(Boolean));
    [...dots.children].forEach((d, j) => d.classList.toggle('active', !focused && j === idx));
    el.__meta = meta;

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
  // Défilement des propositions en restant appuyé sur les points (doigt ou souris)
  let scrubbing = false;
  const dotAt = (x) => [...dots.children].reduce((best, d) => {
    const r = d.getBoundingClientRect();
    const dist = Math.abs(x - (r.left + r.width / 2));
    return !best || dist < best.dist ? { d, dist } : best;
  }, null)?.d;
  const scrubTo = (x) => {
    const d = dotAt(x);
    const i = [...dots.children].indexOf(d);
    if (i >= 0 && (i !== idx || current !== items[i])) {
      controlled = true; // pas de rotation pendant le geste
      idx = i;
      show(items[i], false);
      if (navigator.vibrate) navigator.vibrate(6);
    }
  };
  dots.addEventListener('pointerdown', (e) => {
    scrubbing = true;
    dots.classList.add('scrubbing');
    try { dots.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
    scrubTo(e.clientX);
  });
  dots.addEventListener('pointermove', (e) => scrubbing && scrubTo(e.clientX));
  const endScrub = () => {
    if (!scrubbing) return;
    scrubbing = false;
    dots.classList.remove('scrubbing');
    controlled = false;
    clearTimeout(timer);
    timer = setTimeout(() => showIndex(idx + 1), Math.max(4, state.settings.heroInterval) * 1000);
  };
  dots.addEventListener('pointerup', endScrub);
  dots.addEventListener('pointercancel', endScrub);
  dots.addEventListener('click', (e) => e.preventDefault(), true);

  // Téléphone : le header reste en haut ; toucher une tuile l'affiche, un second toucher ouvre la fiche.
  // Appui long puis glisser le doigt : le header suit la tuile sous le doigt (comme le menu).
  const cleanups = [];
  if (mobile && rowsEl) {
    const cardAt = (x, y) => document.elementFromPoint(x, y)?.closest('.home .rows .card');
    const pick = (c) => {
      if (!c || !c.__meta || current === c.__meta) return;
      document.querySelectorAll('.card.hero-pick').forEach((x) => x.classList.remove('hero-pick'));
      c.classList.add('hero-pick');
      clearTimeout(resumeTimer);
      controlled = true;
      show(c.__meta, true);
      resumeSoonMobile();
    };
    let resumeMob = null;
    const resumeSoonMobile = () => {
      clearTimeout(resumeMob);
      resumeMob = setTimeout(() => {
        if (!document.body.contains(el) || dragging) return;
        document.querySelectorAll('.card.hero-pick').forEach((x) => x.classList.remove('hero-pick'));
        controlled = false;
        current = null;
        showIndex(idx);
      }, 45000);
    };
    let press = null;
    let dragging = false;
    let swallow = false;
    let sx = 0;
    let sy = 0;
    let lastX = 0;
    let lastY = 0;
    let edgeRaf = 0;
    const edgeScroll = () => {
      if (!dragging) return;
      const c = cardAt(lastX, lastY);
      const track = c && c.closest('.track');
      if (track) {
        const r = track.getBoundingClientRect();
        if (lastX < r.left + 36) track.scrollLeft -= 9;
        else if (lastX > r.right - 36) track.scrollLeft += 9;
      }
      pick(cardAt(lastX, lastY));
      edgeRaf = requestAnimationFrame(edgeScroll);
    };
    const onStart = (e) => {
      const c = e.target.closest('.card');
      if (!c || e.touches.length > 1) return;
      sx = lastX = e.touches[0].clientX;
      sy = lastY = e.touches[0].clientY;
      clearTimeout(press);
      press = setTimeout(() => {
        dragging = true;
        rowsEl.classList.add('hero-scrub');
        if (navigator.vibrate) navigator.vibrate(12);
        pick(cardAt(lastX, lastY));
        edgeRaf = requestAnimationFrame(edgeScroll);
      }, 320);
    };
    const onMove = (e) => {
      const t = e.touches[0];
      lastX = t.clientX;
      lastY = t.clientY;
      if (dragging) {
        e.preventDefault();
        return;
      }
      if (Math.hypot(lastX - sx, lastY - sy) > 10) clearTimeout(press);
    };
    const onEnd = () => {
      clearTimeout(press);
      if (!dragging) return;
      dragging = false;
      cancelAnimationFrame(edgeRaf);
      rowsEl.classList.remove('hero-scrub');
      swallow = true;
      setTimeout(() => (swallow = false), 450);
    };
    const onClick = (e) => {
      const c = e.target.closest('.card');
      if (!c) return;
      if (swallow) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Premier toucher : on montre le titre en haut ; second toucher : on ouvre la fiche
      if (c.__meta && current !== c.__meta) {
        e.preventDefault();
        e.stopPropagation();
        pick(c);
      }
    };
    const noMenu = (e) => e.target.closest('.card') && e.preventDefault();
    rowsEl.addEventListener('touchstart', onStart, { passive: true });
    rowsEl.addEventListener('touchmove', onMove, { passive: false });
    rowsEl.addEventListener('touchend', onEnd);
    rowsEl.addEventListener('touchcancel', onEnd);
    rowsEl.addEventListener('click', onClick, true);
    rowsEl.addEventListener('contextmenu', noMenu);
    cleanups.push(() => { clearTimeout(resumeMob); cancelAnimationFrame(edgeRaf); });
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
      cleanups.forEach((f) => f());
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

