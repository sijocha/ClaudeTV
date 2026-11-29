// Fiche film / série façon Nuvio : en-tête (bande-annonce), épisodes, casting, recommandations, infos,
// et sources en plein écran groupées par addon.
import { state, enabledAddons, toggleLibrary, setSetting, isWatched, setWatched } from '../store.js';
import { fetchMeta, fetchStreams, backdropOf, logoOf, supports } from '../stremio.js';
import { getTrailer, getTmdbExtras, resolveTmdbId, getCollection, getCompanyTitles, getSeason } from '../trailers.js';
import { h, icon, toast, trailerLayer, ytCommand, ytEmbedUrl, emptyState, row, go, closeOnBack, sheet, card } from '../ui.js';
import { openPlayer } from './player.js';
import { serverAvailable, torrentUrl } from '../server.js';
import { loader } from '../brand.js';

const LANG_NAMES = { fr: 'Français', en: 'Anglais', es: 'Espagnol', de: 'Allemand', it: 'Italien', ja: 'Japonais', ko: 'Coréen', zh: 'Chinois', pt: 'Portugais', ru: 'Russe', hi: 'Hindi' };

export async function renderDetail(root, type, id, query) {
  const page = h('div', { class: 'page detail' }, loader('', 'center'));
  root.append(page);

  // Recommandation TMDB : on retrouve l'identifiant IMDb pour interroger les addons
  if (id.startsWith('tmdb:')) {
    const imdb = await resolveTmdbId(id).catch(() => null);
    if (imdb) {
      location.replace(`#/detail/${type}/${imdb}`);
      return;
    }
  }

  const meta = await fetchMeta(enabledAddons(), type, id);
  if (!document.body.contains(page)) return;
  if (!meta) {
    page.replaceChildren(h('div', { class: 'page-pad' }, emptyState('Fiche introuvable', 'Aucun addon de métadonnées ne connaît ce titre.')));
    return;
  }
  meta.type = meta.type || type;

  let muted = state.settings.trailerMuted;
  const bg = h('div', { class: 'detail-bg' }, h('img', { src: backdropOf(meta), alt: '' }));
  const logo = logoOf(meta);
  const lib = !!state.library[meta.id];
  const muteBtn = h('button', { class: 'round ghost mute-btn', title: 'Son', 'data-focus': '1', hidden: true }, icon(muted ? 'volumeOff' : 'volumeOn'));
  const trailerBtn = h('button', { class: 'btn', 'data-focus': '1', hidden: true }, icon('movie'), 'Bande-annonce');

  const videos = (meta.videos || []).filter((v) => v.season !== undefined || v.episode !== undefined);
  const isSeries = meta.type === 'series' && videos.length > 0;
  const body = h('div', { class: 'detail-body' });

  const openSources = (video) => renderSources(meta, video);
  const scrollTo = (sel) => {
    const el = body.querySelector(sel);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const f = el.querySelector('[data-focus]');
      if (f) setTimeout(() => f.focus({ preventScroll: true }), 400);
    }
  };

  // Description repliable (3 lignes), « Afficher plus » comme dans Nuvio
  const desc = h('p', { class: 'detail-desc clamp' }, meta.description || '');
  const descMore = h('button', { class: 'desc-more', 'data-focus': '1', hidden: true, onclick: () => {
    const open = desc.classList.toggle('clamp');
    descMore.replaceChildren(open ? 'Afficher plus' : 'Afficher moins', icon(open ? 'down' : 'up'));
  } }, 'Afficher plus', icon('down'));
  const checkClamp = () => requestAnimationFrame(() => { descMore.hidden = desc.scrollHeight <= desc.clientHeight + 2 && desc.classList.contains('clamp'); });
  const fmtRuntime = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`) : null);
  const year = String(meta.releaseInfo || meta.year || '').slice(0, 9);
  const yearEl = year ? h('b', {}, year) : null;
  const runEl = h('b', { hidden: !meta.runtime }, meta.runtime || '');
  const certEl = h('span', { class: 'cert', hidden: true });
  const imdbEl = h('span', { class: 'imdb', hidden: !meta.imdbRating }, 'IMDb ', h('b', {}, meta.imdbRating || ''));
  const metaLine = h('div', { class: 'detail-metarow' }, yearEl, runEl, certEl, imdbEl, h('span', { class: 'pill' }, meta.type === 'series' ? 'Série' : 'Film'));
  const genresLine = h('div', { class: 'detail-genres' }, (meta.genres || []).slice(0, 3).join(' • '));
  const crewLine = h('p', { class: 'detail-crew', hidden: true });
  const prodSlot = h('section', { class: 'detail-prod', hidden: true });
  const libBtn = h('button', {
    class: 'round ghost lib-btn', 'data-focus': '1', title: 'Ma liste',
    onclick: () => {
      const now = toggleLibrary(meta);
      libBtn.replaceChildren(icon(now ? 'check' : 'plus'));
      toast(now ? 'Ajouté à Ma liste' : 'Retiré de Ma liste');
    },
  }, icon(lib ? 'check' : 'plus'));
  let trailerRef = null;
  // Téléphone : un seul bouton « … » qui regroupe les actions secondaires dans une feuille
  const moreBtn = h('button', { class: 'round ghost more-btn', 'data-focus': '1', 'aria-label': 'Plus d’actions', onclick: () => {
    const inLib = !!state.library[meta.id];
    const opts = [
      trailerRef ? { value: 'trailer', label: 'Bande-annonce', sub: trailerRef.lang === 'fr' ? 'Version française' : null } : null,
      { value: 'lib', label: inLib ? 'Retirer de Ma liste' : 'Ajouter à Ma liste' },
      isSeries ? { value: 'eps', label: 'Épisodes' } : null,
      { value: 'info', label: 'Casting et infos' },
      !muteBtn.hidden ? { value: 'mute', label: muted ? 'Activer le son' : 'Couper le son' } : null,
    ].filter(Boolean);
    sheet({ title: meta.name, options: opts, onPick: (v) => {
      if (v === 'trailer') trailerModal(trailerRef.ytId);
      if (v === 'lib') libBtn.click();
      if (v === 'eps') scrollTo('.episodes-section');
      if (v === 'info') scrollTo('.more-info');
      if (v === 'mute') muteBtn.click();
    } });
  } }, h('span', { class: 'dots3' }, h('i'), h('i'), h('i')));
  const info = h('div', { class: 'detail-info' },
    logo ? h('img', { class: 'detail-logo', src: logo, alt: meta.name, onerror: (e) => e.target.replaceWith(h('h1', { class: 'detail-title' }, meta.name)) }) : h('h1', { class: 'detail-title' }, meta.name),
    genresLine,
    h('div', { class: 'hero-actions detail-actions' },
      h('button', { class: 'btn primary play-btn', 'data-focus': '1', onclick: () => (isSeries ? scrollTo('.episodes-section') : openSources(null)) }, icon('play'), isSeries ? 'Épisodes' : 'Lecture'),
      trailerBtn,
      h('button', { class: 'btn info-btn', 'data-focus': '1', onclick: () => scrollTo('.more-info') }, icon('info'), 'Plus d’infos'),
      libBtn,
      muteBtn
    ),
    metaLine,
    crewLine,
    desc,
    descMore,
    prodSlot
  );
  const back = h('button', { class: 'round ghost detail-back', 'data-focus': '1', 'aria-label': 'Retour', onclick: () => (history.length > 1 ? history.back() : go('/')) }, icon('left'));

  page.replaceChildren(bg, h('div', { class: 'detail-shade' }), back, h('div', { class: 'detail-top' }, info), body);
  checkClamp();

  // Épisodes
  if (isSeries) body.append(episodes(meta, videos, (v) => openSources(v), getTmdbExtras(meta)));

  // Sections « Plus d'infos » : casting, recommandations, fiche technique
  const castSlot = h('section', { class: 'detail-section cast-section' });
  const recoSlot = h('div', { class: 'reco-slot' });
  const vidSlot = h('section', { class: 'row vid-section' });
  const sagaSlot = h('div', { class: 'saga-slot' });
  const factsSlot = h('section', { class: 'detail-section facts-section' });
  body.append(h('div', { class: 'more-info' }, castSlot, vidSlot, sagaSlot, recoSlot, factsSlot));
  // Note IMDb absente de l'addon de métadonnées : on la demande à Cinemeta
  if (!meta.imdbRating && /^tt\d+/.test(meta.id)) {
    fetch(`https://v3-cinemeta.strem.io/meta/${meta.type}/${meta.id.split(':')[0]}.json`).then((r) => r.json()).then((d) => {
      const v = d && d.meta && d.meta.imdbRating;
      if (v) { imdbEl.querySelector('b').textContent = v; imdbEl.hidden = false; }
    }).catch(() => {});
  }
  drawCast(castSlot, (meta.cast || []).map((n) => ({ name: n })));
  drawFacts(factsSlot, meta, null);

  getTmdbExtras(meta).then((x) => {
    if (!document.body.contains(page)) return;
    if (!x) {
      if (!state.settings.tmdbKey) recoSlot.append(h('p', { class: 'muted small hint-tmdb' }, 'Ajoute ta clé TMDB (Réglages › Accueil & menu) pour le casting avec photos, les recommandations et les résumés en français.'));
      return;
    }
    if (x.overview) desc.textContent = x.overview;
    if (x.genres.length) genresLine.textContent = x.genres.slice(0, 3).join(' • ');
    if (x.tagline) desc.before(h('p', { class: 'detail-tagline' }, x.tagline));
    if (x.runtime) { runEl.textContent = fmtRuntime(x.runtime); runEl.hidden = false; }
    if (x.certification) { certEl.textContent = x.certification; certEl.hidden = false; }
    const who = x.directors.length ? ['Réalisateur', x.directors] : x.creators.length ? ['Création', x.creators] : null;
    if (who) { crewLine.replaceChildren(h('span', { class: 'muted' }, who[0] + (who[1].length > 1 ? 's' : '') + ' : '), who[1].slice(0, 2).join(', ')); crewLine.hidden = false; }
    // Production : chaque société ouvre la liste de ses autres titres
    const comps = (x.companies || []).slice(0, 6);
    if (comps.length) {
      prodSlot.replaceChildren(h('h2', { class: 'section-title' }, 'Production'), h('div', { class: 'prod-logos' }, comps.map((c) =>
        h('a', { class: 'prod-logo' + (c.logo ? '' : ' text'), title: c.name, 'data-focus': '1', href: `#/company/${c.kind}/${c.id}?${c.net ? 'net=1&' : ''}name=${encodeURIComponent(c.name)}` },
          c.logo ? h('img', { src: c.logo, alt: c.name, loading: 'lazy' }) : h('span', {}, c.name)))));
      prodSlot.hidden = false;
    }
    checkClamp();
    if (x.cast.length) drawCast(castSlot, x.cast);
    // Bandes-annonces et extraits
    if (x.videos && x.videos.length) {
      vidSlot.replaceChildren(h('div', { class: 'row-head' }, h('h2', { class: 'row-title' }, 'Bandes-annonces et extraits')),
        h('div', { class: 'track vid-track' }, x.videos.map((v) => h('button', { class: 'vid-card', 'data-focus': '1', onclick: () => trailerModal(v.key) },
          h('div', { class: 'vid-thumb' }, h('img', { src: `https://i.ytimg.com/vi/${v.key}/hqdefault.jpg`, alt: '', loading: 'lazy' }), h('i', { class: 'vid-play' }, icon('play'))),
          h('b', {}, v.name), h('small', { class: 'muted' }, [v.type === 'Trailer' ? 'Bande-annonce' : v.type === 'Teaser' ? 'Teaser' : 'Extrait', v.lang ? v.lang.toUpperCase() : null].filter(Boolean).join(' · '))))));
    }
    // Saga (Dune, Harry Potter…)
    if (x.collection) {
      getCollection(x.collection.id).then((c) => {
        if (!c || c.parts.length < 2 || !document.body.contains(page)) return;
        sagaSlot.replaceChildren(row(c.name, c.parts, { style: 'poster' }));
      }).catch(() => {});
    }
    if (x.recommendations.length) recoSlot.replaceChildren(row('Similaires', x.recommendations, { style: 'poster' }));
    drawFacts(factsSlot, meta, x);
  });

  // Bande-annonce (fond + bouton)
  getTrailer(meta).then((tr) => {
    if (!tr || !document.body.contains(page)) return;
    trailerRef = tr;
    trailerBtn.hidden = false;
    trailerBtn.onclick = () => trailerModal(tr.ytId);
    if (tr.lang === 'fr') trailerBtn.append(h('span', { class: 'pill accent' }, 'VF'));
    if (!state.settings.focusTrailer) return;
    setTimeout(() => {
      if (!document.body.contains(page)) return;
      const iframe = trailerLayer(tr.ytId, { muted, start: tr.lang === 'fr' ? 0 : 5 });
      bg.append(iframe);
      page.classList.add('trailer-on');
      muteBtn.hidden = false;
      muteBtn.onclick = () => {
        muted = !muted;
        ytCommand(iframe, muted ? 'mute' : 'unMute');
        muteBtn.replaceChildren(icon(muted ? 'volumeOff' : 'volumeOn'));
      };
    }, Math.max(1, state.settings.trailerDelay) * 1000 + 1000);
  });

  if (query.get('play') === '1') isSeries ? setTimeout(() => scrollTo('.episodes-section'), 300) : openSources(null);
  if (query.get('info') === '1') setTimeout(() => scrollTo('.more-info'), 500);
  if (query.get('resume')) {
    const vid = query.get('resume');
    openSources(videos.find((x) => x.id === vid) || null);
  }
}

function initials(name) {
  return (name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

function drawCast(slot, cast) {
  if (!cast.length) return slot.replaceChildren();
  slot.replaceChildren(
    h('h2', {}, 'Casting'),
    h('div', { class: 'cast-track' },
      cast.map((c) => h('a', { class: 'person', 'data-focus': '1', href: c.id ? `#/person/${c.id}` : `#/search?q=${encodeURIComponent(c.name)}` },
        h('div', { class: 'person-photo' }, c.photo ? h('img', { src: c.photo, alt: '', loading: 'lazy', onerror: (e) => e.target.replaceWith(h('span', {}, initials(c.name))) }) : h('span', {}, initials(c.name))),
        h('b', {}, c.name),
        c.character ? h('small', { class: 'muted' }, c.character) : null
      ))
    )
  );
}

function fmtDate(d) {
  try {
    return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {
    return d;
  }
}
function fmtMoney(n) {
  return n ? (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' M$' : null;
}

function drawFacts(slot, meta, x) {
  const facts = [
    ['Réalisation', (x && x.directors.length ? x.directors : [].concat(meta.director || [])).join(', ')],
    ['Création', x && x.creators.length ? x.creators.join(', ') : ''],
    ['Scénario', (x && x.writers.length ? x.writers : [].concat(meta.writer || [])).join(', ')],
    ['Musique', x && x.composer.length ? x.composer.join(', ') : ''],
    ['Sortie', x && x.release ? fmtDate(x.release) : meta.released ? fmtDate(meta.released) : meta.releaseInfo || ''],
    ['Durée', x && x.runtime ? `${Math.floor(x.runtime / 60) ? Math.floor(x.runtime / 60) + ' h ' : ''}${x.runtime % 60} min` : meta.runtime || ''],
    ['Saisons', x && x.seasons ? `${x.seasons} saison${x.seasons > 1 ? 's' : ''}${x.episodes ? ` · ${x.episodes} épisodes` : ''}` : ''],
    ['Statut', x && x.status ? ({ 'Returning Series': 'En cours', Ended: 'Terminée', Canceled: 'Annulée', Released: 'Sorti', 'In Production': 'En production' }[x.status] || x.status) : ''],
    ['Pays', x && x.countries.length ? x.countries.join(', ') : meta.country || ''],
    ['Langue originale', x && x.language ? LANG_NAMES[x.language] || x.language.toUpperCase() : ''],
    [meta.type === 'series' ? 'Chaîne' : 'Studio', x && x.studios.length ? x.studios.join(', ') : ''],
    ['Note IMDb', meta.imdbRating ? `${meta.imdbRating} / 10` : ''],
    ['Note TMDB', x && x.vote ? `${x.vote} / 10` : ''],
    ['Récompenses', meta.awards || ''],
    ['Budget', x ? fmtMoney(x.budget) : ''],
    ['Recettes', x ? fmtMoney(x.revenue) : ''],
  ].filter(([, v]) => v);
  if (!facts.length) return slot.replaceChildren();
  slot.replaceChildren(
    h('h2', {}, 'Infos'),
    h('dl', { class: 'facts' }, facts.map(([k, v]) => h('div', { class: 'fact' }, h('dt', {}, k), h('dd', {}, v))))
  );
}

// Saisons et épisodes façon Nuvio : saisons en texte ou en affiches, épisodes en grandes cartes,
// appui long pour marquer l'épisode ou la saison comme vus.
function episodes(meta, videos, onPick, extrasP) {
  const seasons = [...new Set(videos.map((v) => v.season || 0))].sort((a, b) => (a === 0) - (b === 0) || a - b);
  let current = seasons.find((s) => s > 0) ?? seasons[0];
  let extras = null;
  const list = h('div', { class: 'ep-track' });
  const select = h('div', { class: 'season-select' });
  const viewBtn = h('button', { class: 'season-view', 'data-focus': '1', onclick: () => {
    setSetting('seasonView', (state.settings.seasonView || 'text') === 'text' ? 'posters' : 'text');
    drawSeasons();
  } });
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  function drawSeasons() {
    const mode = state.settings.seasonView || 'text';
    viewBtn.textContent = mode === 'text' ? 'Texte' : 'Affiches';
    select.className = 'season-select ' + mode;
    select.replaceChildren(...seasons.map((sn) => {
      const label = sn === 0 ? 'Bonus' : `Saison ${sn}`;
      const poster = (extras && extras.seasonPosters && extras.seasonPosters[sn]) || meta.poster;
      const allSeen = videos.filter((v) => (v.season || 0) === sn).every((v) => isWatched(v.id));
      return h('button', { class: 'season-btn' + (sn === current ? ' active' : '') + (allSeen ? ' seen' : ''), 'data-focus': '1', 'data-season': sn, onclick: () => drawEpisodes(sn) },
        mode === 'posters' ? h('div', { class: 'season-poster' }, poster ? h('img', { src: poster, alt: '', loading: 'lazy' }) : null, allSeen ? h('i', { class: 'seen-badge' }, icon('check')) : null) : null,
        h('span', {}, label));
    }));
  }
  async function drawEpisodes(sn) {
    current = sn;
    [...select.children].forEach((b) => b.classList.toggle('active', Number(b.dataset.season) === sn));
    const eps = videos.filter((v) => (v.season || 0) === sn).sort((a, b) => (a.episode || 0) - (b.episode || 0));
    const render = (tm) => list.replaceChildren(...eps.map((v) => {
      const t = (tm && tm[v.episode]) || {};
      const prog = state.progress[v.id];
      const seen = isWatched(v.id);
      const date = v.released || t.air;
      const future = date && new Date(date) > new Date();
      const img = t.still || v.thumbnail;
      const runtime = t.runtime ? `${t.runtime} min` : null;
      const rating = v.rating || t.vote;
      const el = h('button', { class: 'ep-card' + (future ? ' future' : '') + (seen ? ' seen' : ''), 'data-focus': '1', 'data-id': v.id },
        img ? h('img', { class: 'ep-img', src: img, alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }) : null,
        h('div', { class: 'ep-shade' }),
        seen ? h('i', { class: 'seen-badge' }, icon('check')) : null,
        h('div', { class: 'ep-body' },
          h('span', { class: 'ep-badge' }, `S${v.season} E${v.episode}`),
          h('b', { class: 'ep-title' }, t.name || v.name || v.title || `Épisode ${v.episode}`),
          (t.overview || v.overview || v.description) ? h('p', { class: 'ep-desc' }, t.overview || v.overview || v.description) : null,
          h('div', { class: 'ep-meta' },
            h('span', {}, [runtime, rating ? null : null].filter(Boolean).join(''), rating ? h('span', { class: 'imdb' }, ' IMDb ', h('b', {}, String(rating))) : null),
            h('span', {}, future ? 'Bientôt · ' + fmtDate(date) : fmtDate(date)))),
        prog && !seen ? h('div', { class: 'card-progress' }, h('i', { style: { width: Math.round((prog.pos / prog.dur) * 100) + '%' } })) : null);
      // toucher : sources ; appui long : marquer comme vu
      let timer = null;
      let longDone = false;
      let sx = 0;
      let sy = 0;
      el.addEventListener('touchstart', (e) => {
        longDone = false;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        timer = setTimeout(() => { longDone = true; if (navigator.vibrate) navigator.vibrate(12); epMenu(v, eps); }, 480);
      }, { passive: true });
      el.addEventListener('touchmove', (e) => { if (Math.hypot(e.touches[0].clientX - sx, e.touches[0].clientY - sy) > 10) clearTimeout(timer); }, { passive: true });
      ['touchend', 'touchcancel'].forEach((ev) => el.addEventListener(ev, () => clearTimeout(timer)));
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!longDone) { longDone = true; epMenu(v, eps); } });
      el.addEventListener('click', (e) => { if (longDone) { e.preventDefault(); longDone = false; return; } onPick(v); });
      el.addEventListener('keydown', (e) => { if (e.key === 'ContextMenu' || e.key === 'm') { e.preventDefault(); epMenu(v, eps); } });
      return el;
    }));
    render(null);
    if (extras && extras.kind === 'tv' && sn > 0) {
      const tm = await getSeason(extras.tmdbId, sn);
      if (tm && current === sn) render(tm);
    }
  }
  function epMenu(v, eps) {
    const seen = isWatched(v.id);
    const seasonSeen = eps.every((x) => isWatched(x.id));
    const before = eps.filter((x) => (x.episode || 0) <= (v.episode || 0));
    sheet({ title: `S${v.season} E${v.episode} · ${v.name || v.title || 'Épisode'}`, options: [
      { value: 'ep', label: seen ? 'Marquer comme non vu' : 'Marquer comme vu' },
      !seen && before.length > 1 ? { value: 'upto', label: 'Marquer comme vus jusqu’ici', sub: `Épisodes 1 à ${v.episode}` } : null,
      { value: 'season', label: seasonSeen ? 'Marquer la saison comme non vue' : 'Marquer la saison comme vue', sub: `Saison ${v.season} · ${eps.length} épisodes` },
      { value: 'play', label: 'Lire' },
    ].filter(Boolean), onPick: (k) => {
      if (k === 'ep') setWatched([v.id], !seen);
      if (k === 'upto') setWatched(before.map((x) => x.id), true);
      if (k === 'season') setWatched(eps.map((x) => x.id), !seasonSeen);
      if (k === 'play') return onPick(v);
      drawSeasons();
      drawEpisodes(current);
    } });
  }
  drawSeasons();
  drawEpisodes(current);
  if (extrasP) extrasP.then((x) => { extras = x; drawSeasons(); drawEpisodes(current); });
  return h('section', { class: 'detail-section episodes-section' }, h('div', { class: 'season-head' }, h('h2', {}, 'Saisons'), viewBtn), select, list);
}

// ---------- Analyse d'une source (titre / description fournis par l'addon) ----------
export function parseStream(s) {
  const bh = s.behaviorHints || {};
  const text = [s.name, s.title, s.description, bh.filename].filter(Boolean).join('\n');
  const t = text.replace(/[._]/g, ' ');
  const tags = [];
  const has = (re) => re.test(t);
  const quality = has(/2160p|\b4k\b|\buhd\b/i) ? '4K' : has(/1080p|\bfhd\b/i) ? '1080p' : has(/720p/i) ? '720p' : has(/480p|576p|\bsd\b/i) ? 'SD' : '';
  const hdr = has(/\b(dv|dovi|dolby ?vision)\b/i) ? (has(/hdr/i) ? 'DV · HDR' : 'DV') : has(/hdr10\+|hdr10plus/i) ? 'HDR10+' : has(/\bhdr/i) ? 'HDR' : '';
  if (has(/remux/i)) tags.push('REMUX');
  else if (has(/blu-?ray|bdrip|brrip/i)) tags.push('BluRay');
  else if (has(/web-?dl/i)) tags.push('WEB-DL');
  else if (has(/web-?rip/i)) tags.push('WEBRip');
  else if (has(/hdtv/i)) tags.push('HDTV');
  else if (has(/\b(cam|hdcam|telesync)\b/i)) tags.push('CAM');
  const codec = has(/\bav1\b/i) ? 'AV1' : has(/x265|hevc|h ?265/i) ? 'HEVC' : has(/x264|h ?264|\bavc\b/i) ? 'H.264' : '';
  if (codec) tags.push(codec);
  const audio = has(/atmos/i) ? 'Atmos' : has(/truehd/i) ? 'TrueHD' : has(/dts-?hd|dts ?x|\bdts\b/i) ? 'DTS' : has(/\b(ddp|dd\+|eac3|e-ac-3)/i) ? 'DD+' : has(/\b(ac3|dd5|dd 5)/i) ? 'AC3' : has(/\baac\b/i) ? 'AAC' : '';
  if (audio) tags.push(audio);
  const ch = /\b([257]\.[01])\b/.exec(t);
  if (ch) tags.push(ch[1]);
  const langs = [];
  if (/\bmulti\b/i.test(t)) langs.push('MULTI');
  if (/\b(truefrench|vff)\b/i.test(t)) langs.push('VFF');
  else if (/\bvfq\b/i.test(t)) langs.push('VFQ');
  else if (/\b(french|vf|vf2|vfi)\b/i.test(t) || /🇫🇷/.test(text)) langs.push('VF');
  if (/\bvostfr\b/i.test(t)) langs.push('VOSTFR');
  if (/🇬🇧|🇺🇸|\benglish\b/i.test(text) && !langs.includes('MULTI')) langs.push('EN');
  const sizeM = /(\d+(?:[.,]\d+)?)\s?(TB|To|GB|Go|GiB|MB|Mo|MiB)\b/i.exec(text);
  const unit = sizeM ? ({ t: 'To', g: 'Go', m: 'Mo' }[sizeM[2][0].toLowerCase()]) : '';
  const size = sizeM ? `${sizeM[1].replace(',', '.')} ${unit}` : '';
  const seedM = /👤\s?(\d+)|seed(?:er)?s?[:\s]+(\d+)/i.exec(text);
  const seeders = seedM ? Number(seedM[1] || seedM[2]) : null;
  const cached = /⚡|\[(RD|AD|TB|PM|DL|OC|ED|PKP)\+\]|\bcached\b|instant/i.test(text);
  const fr = langs.some((l) => ['MULTI', 'VFF', 'VFQ', 'VF'].includes(l));
  const kind = s.url ? 'direct' : s.infoHash ? 'torrent' : s.ytId ? 'youtube' : s.externalUrl ? 'lien' : '?';
  // Ligne principale : nom de fichier si connu, sinon première ligne utile
  const lines = (s.title || s.description || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const main = bh.filename || lines[0] || (s.name || '').replace(/\n/g, ' ');
  const rest = lines.filter((l) => l !== main).slice(0, 3);
  return { quality, hdr, tags, langs, size, seeders, cached, fr, kind, main, rest };
}

// ---------- Sources en plein écran, séparées par addon ----------
function renderSources(meta, video) {
  document.querySelector('.sources')?.remove();
  const videoId = video ? video.id : meta.id;
  const label = video ? `S${video.season} · É${video.episode}${video.name || video.title ? ' — ' + (video.name || video.title) : ''}` : meta.releaseInfo || '';
  const addons = enabledAddons().filter((a) => supports(a.manifest, 'stream', meta.type, videoId));

  const view = { addon: 'all', quality: 'Toutes', frOnly: false };
  const results = new Map(addons.map((a) => [a.manifest.id, { addon: a, streams: [], status: 'loading', error: null }]));

  const side = h('nav', { class: 'src-addons' });
  const filters = h('div', { class: 'src-filters' });
  const list = h('div', { class: 'src-list' });
  // Retour du téléphone : ferme la liste des sources au lieu de quitter la fiche
  const close = closeOnBack(() => {
    overlay.classList.remove('open');
    document.removeEventListener('keydown', onKey, true);
    setTimeout(() => overlay.remove(), 250);
    const back = document.querySelector('.detail .hero-actions [data-focus]');
    if (back) back.focus({ preventScroll: true });
  });
  const onKey = (e) => {
    if (document.querySelector('.player')) return;
    if (e.key === 'Escape' || (e.key === 'Backspace' && !/input|textarea/i.test(e.target.tagName || ''))) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  const overlay = h('div', { class: 'sources' },
    h('div', { class: 'src-bg' }, h('img', { src: backdropOf(meta), alt: '' })),
    h('header', { class: 'src-head' },
      h('button', { class: 'round ghost', 'data-focus': '1', onclick: close, title: 'Retour' }, icon('left')),
      meta.poster ? h('img', { class: 'src-poster', src: meta.poster, alt: '' }) : null,
      h('div', { class: 'src-title' }, h('small', { class: 'muted' }, 'Sources'), h('h2', {}, meta.name), label ? h('span', { class: 'muted' }, label) : null)
    ),
    h('div', { class: 'src-main' }, side, h('div', { class: 'src-content' }, filters, list))
  );
  document.body.append(overlay);
  document.addEventListener('keydown', onKey, true);
  requestAnimationFrame(() => overlay.classList.add('open'));

  if (!addons.length) {
    list.append(emptyState('Aucun addon de sources', 'Installe un addon de sources (AIOStreams, Lumio, Torrentio…) dans Réglages › Addons.'));
    return;
  }

  const QORDER = { '4K': 0, '1080p': 1, '720p': 2, SD: 3, '': 4 };
  const sorted = (items) => items.sort((a, b) => (b.p.cached - a.p.cached) || (QORDER[a.p.quality] - QORDER[b.p.quality]) || ((b.p.seeders || 0) - (a.p.seeders || 0)));
  const visible = (r) => r.streams.filter((x) => (view.quality === 'Toutes' || x.p.quality === view.quality) && (!view.frOnly || x.p.fr));

  function drawSide() {
    const all = [...results.values()];
    const total = all.reduce((n, r) => n + visible(r).length, 0);
    const loading = all.some((r) => r.status === 'loading');
    const btn = (key, name, count, status, logo) =>
      h('button', { class: 'src-addon' + (view.addon === key ? ' active' : ''), 'data-focus': '1', 'data-key': key, onclick: () => { view.addon = key; drawAll(); } },
        logo ? h('img', { src: logo, alt: '', onerror: (e) => e.target.remove() }) : h('span', { class: 'src-addon-ico' }, icon(key === 'all' ? 'list' : 'puzzle')),
        h('span', { class: 'src-addon-name' }, name),
        status === 'loading' ? loader('', 'tiny') : status === 'error' ? h('em', { class: 'src-err' }, '!') : h('em', {}, String(count))
      );
    side.replaceChildren(
      btn('all', 'Toutes', total, loading ? 'loading' : 'ok'),
      ...all.map((r) => btn(r.addon.manifest.id, r.addon.manifest.name, visible(r).length, r.status, r.addon.manifest.logo))
    );
  }

  function drawFilters() {
    const allStreams = [...results.values()].flatMap((r) => r.streams);
    const qs = ['Toutes', ...['4K', '1080p', '720p', 'SD'].filter((q) => allStreams.some((x) => x.p.quality === q))];
    filters.replaceChildren(
      ...qs.map((q) => h('button', { class: 'chip' + (view.quality === q ? ' active' : ''), 'data-focus': '1', 'data-key': 'q' + q, onclick: () => { view.quality = q; drawAll(); } }, q)),
      allStreams.some((x) => x.p.fr) ? h('button', { class: 'chip' + (view.frOnly ? ' active' : ''), 'data-focus': '1', 'data-key': 'fr', onclick: () => { view.frOnly = !view.frOnly; drawAll(); } }, '🇫🇷 Français') : null
    );
  }

  function streamRow(addon, s, p, i) {
    return h('button', { class: `src-item q-${(p.quality || 'na').toLowerCase()}${p.kind === 'torrent' ? ' is-torrent' : ''}`, 'data-focus': '1', 'data-key': addon.manifest.id + ':' + i, onclick: () => pick(addon, s) },
      h('div', { class: 'src-q' }, h('b', {}, p.quality || '—'), p.hdr ? h('small', {}, p.hdr) : null),
      h('div', { class: 'src-body' },
        h('div', { class: 'src-name' }, p.main),
        p.rest.length ? h('div', { class: 'src-rest muted' }, p.rest.join(' · ')) : null,
        h('div', { class: 'src-tags' },
          p.cached ? h('span', { class: 'tag ok' }, '⚡ En cache') : null,
          p.langs.map((l) => h('span', { class: 'tag lang' + (['VF', 'VFF', 'VFQ', 'MULTI'].includes(l) ? ' fr' : '') }, l)),
          p.size ? h('span', { class: 'tag' }, p.size) : null,
          p.tags.map((t) => h('span', { class: 'tag' }, t)),
          p.seeders !== null ? h('span', { class: 'tag' }, '👤 ' + p.seeders) : null,
          h('span', { class: 'tag ghost' }, { direct: 'Lien direct', torrent: 'Torrent', youtube: 'YouTube', lien: 'Lien externe' }[p.kind] || '?')
        )
      ),
      h('div', { class: 'src-play' }, icon('play'))
    );
  }

  function drawList() {
    const groups = [...results.values()].filter((r) => view.addon === 'all' || r.addon.manifest.id === view.addon);
    const blocks = [];
    groups.forEach((r) => {
      const items = sorted(visible(r));
      const headLine = h('div', { class: 'src-group-head' },
        h('h3', {}, r.addon.manifest.name),
        h('span', { class: 'muted small' }, r.status === 'loading' ? 'Recherche…' : r.status === 'error' ? 'Indisponible (' + r.error + ')' : `${items.length} source${items.length > 1 ? 's' : ''}`)
      );
      if (r.status === 'loading' && !items.length) return blocks.push(h('section', { class: 'src-group' }, headLine, loader('Recherche des sources', 'inline')));
      if (!items.length && view.addon === 'all') return; // groupes vides masqués dans « Toutes »
      blocks.push(h('section', { class: 'src-group' }, headLine, items.length ? items.map((x, i) => streamRow(r.addon, x.s, x.p, i)) : h('p', { class: 'muted' }, 'Aucune source avec ces filtres.')));
    });
    if (!blocks.length) blocks.push(h('p', { class: 'muted src-empty' }, [...results.values()].some((r) => r.status === 'loading') ? 'Recherche des sources…' : 'Aucune source trouvée.'));
    list.replaceChildren(...blocks);
  }

  function drawAll() {
    // On garde la sélection (clavier / manette) à travers les rafraîchissements
    const key = document.activeElement && overlay.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    drawSide();
    drawFilters();
    drawList();
    if (key) overlay.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  // Épisode suivant (séries) : ouvre ses sources depuis le lecteur
  const eps = (meta.videos || []).filter((x) => x.season !== undefined).sort((a, b) => (a.season - b.season) || (a.episode - b.episode));
  const nextVid = video ? eps.filter((x) => x.season > 0)[eps.filter((x) => x.season > 0).findIndex((x) => x.id === video.id) + 1] : null;
  const playerOpts = (addon) => ({
    meta, video, videoId, addonName: addon.manifest.name,
    onSwitch: () => {},
    next: nextVid ? { label: `S${nextVid.season}E${nextVid.episode}`, play: () => close().then(() => renderSources(meta, nextVid)) } : null,
  });
  async function pick(addon, s) {
    if (s.url) openPlayer({ ...playerOpts(addon), stream: s });
    else if (s.ytId) trailerModal(s.ytId, true);
    else if (s.externalUrl) window.open(s.externalUrl, '_blank', 'noopener');
    else if (s.infoHash) {
      if (!(await serverAvailable(true))) {
        toast('Pour lire les torrents, lance Stremio (ou Stremio Service) sur ce PC : Moire utilisera son serveur de streaming.', 7000);
        return;
      }
      toast('Préparation du torrent…', 2000);
      try {
        const url = await torrentUrl(s);
        openPlayer({ ...playerOpts(addon), stream: { ...s, url } });
      } catch (e) {
        toast('Torrent impossible à démarrer : ' + e.message, 5000);
      }
    }
  }

  drawAll();
  setTimeout(() => overlay.querySelector('.src-addon')?.focus({ preventScroll: true }), 50);
  fetchStreams(addons, meta.type, videoId, (addon, streams, err) => {
    const r = results.get(addon.manifest.id);
    r.status = err ? 'error' : 'ok';
    r.error = err ? err.message : null;
    r.streams = streams.map((s) => ({ s, p: parseStream(s) }));
    drawAll();
  });
}

export function trailerModal(ytId, sound = true) {
  const close = closeOnBack(() => {
    m.remove();
    document.removeEventListener('keydown', onKey, true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
  const onKey = (e) => {
    if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  const m = h('div', { class: 'modal', onclick: (e) => e.target === m && close() },
    h('div', { class: 'modal-video' },
      h('iframe', { src: ytEmbedUrl(ytId, { muted: !sound, controls: true }), allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: true, title: 'Bande-annonce' }),
    ),
    h('button', { class: 'round modal-close', onclick: close, 'data-focus': '1', 'aria-label': 'Fermer' }, icon('close'))
  );
  document.body.append(m);
  document.addEventListener('keydown', onKey, true);
  m.querySelector('.modal-close').focus();
}

export { row, go };

// Autres titres d'une société de production / d'une chaîne
export function renderCompany(root, kind, id, query) {
  const name = query.get('name') || 'Production';
  const grid = h('div', { class: 'grid grid-poster discover-grid' });
  const more = h('div', { class: 'discover-more' });
  root.append(h('div', { class: 'page page-pad company' },
    h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, name), h('button', { class: 'round ghost', 'data-focus': '1', 'aria-label': 'Retour', onclick: () => history.back() }, icon('left'))),
    grid, more));
  if (!state.settings.tmdbKey.trim()) {
    grid.append(emptyState('Clé TMDB nécessaire', 'Ajoute ta clé TMDB dans Réglages › Accueil & menu pour voir les autres titres de cette production.'));
    return;
  }
  let page = 1;
  let busy = false;
  let done = false;
  const seen = new Set();
  const load = async () => {
    if (busy || done) return;
    busy = true;
    more.replaceChildren(loader('', 'inline'));
    const list = await getCompanyTitles({ id, kind, net: query.get('net') === '1' }, page).catch(() => []);
    busy = false;
    more.replaceChildren();
    const fresh = list.filter((m) => !seen.has(m.id));
    fresh.forEach((m) => seen.add(m.id));
    grid.append(...fresh.map((m) => card(m, 'poster', { caption: m.releaseInfo || ' ' })));
    if (!fresh.length || page >= 10) done = true;
    page++;
  };
  new IntersectionObserver((e) => e[0].isIntersecting && document.body.contains(more) && load(), { rootMargin: '600px' }).observe(more);
  load();
}
