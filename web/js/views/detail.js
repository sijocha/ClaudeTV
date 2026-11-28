// Fiche film / série : fond + bande-annonce, infos, saisons/épisodes, sources.
import { state, enabledAddons, toggleLibrary } from '../store.js';
import { fetchMeta, fetchStreams, backdropOf, logoOf } from '../stremio.js';
import { getTrailer, getLocalInfo } from '../trailers.js';
import { h, icon, toast, trailerLayer, ytCommand, ytEmbedUrl, emptyState, row } from '../ui.js';
import { openPlayer } from './player.js';
import { serverAvailable, torrentUrl } from '../server.js';

export async function renderDetail(root, type, id, query) {
  const page = h('div', { class: 'page detail' }, h('div', { class: 'loader center' }, 'Chargement…'));
  root.append(page);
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
  const muteBtn = h('button', { class: 'round ghost', title: 'Son', 'data-focus': '1', hidden: true }, icon(muted ? 'volumeOff' : 'volumeOn'));

  const streamsPanel = h('aside', { class: 'streams-panel' });
  const trailerBtn = h('button', { class: 'btn', 'data-focus': '1', hidden: true }, icon('movie'), 'Bande-annonce');

  const videos = (meta.videos || []).filter((v) => v.season !== undefined || v.episode !== undefined);
  const isSeries = meta.type === 'series' && videos.length > 0;

  const playMain = () => {
    if (isSeries) {
      const firstUnwatched = videos.find((v) => (v.season || 0) > 0) || videos[0];
      openStreams(meta, firstUnwatched);
    } else openStreams(meta, null);
  };

  const info = h('div', { class: 'detail-info' },
    logo ? h('img', { class: 'detail-logo', src: logo, alt: meta.name, onerror: (e) => e.target.replaceWith(h('h1', { class: 'detail-title' }, meta.name)) }) : h('h1', { class: 'detail-title' }, meta.name),
    h('div', { class: 'hero-meta' },
      meta.imdbRating ? h('span', { class: 'rating' }, icon('star'), meta.imdbRating) : null,
      meta.releaseInfo || meta.year ? h('span', {}, meta.releaseInfo || meta.year) : null,
      meta.runtime ? h('span', {}, meta.runtime) : null,
      h('span', { class: 'pill' }, meta.type === 'series' ? 'Série' : 'Film'),
      meta.genres ? h('span', { class: 'muted' }, meta.genres.join(' • ')) : null
    ),
    h('p', { class: 'detail-desc' }, meta.description || ''),
    h('div', { class: 'hero-actions' },
      h('button', { class: 'btn primary', 'data-focus': '1', onclick: playMain }, icon('play'), isSeries ? 'Épisodes & sources' : 'Lecture'),
      trailerBtn,
      h('button', {
        class: 'round ghost', 'data-focus': '1', title: 'Ma liste',
        onclick: (e) => {
          const now = toggleLibrary(meta);
          e.currentTarget.replaceChildren(icon(now ? 'check' : 'plus'));
          toast(now ? 'Ajouté à Ma liste' : 'Retiré de Ma liste');
        },
      }, icon(lib ? 'check' : 'plus')),
      muteBtn
    ),
    credits(meta)
  );

  const body = h('div', { class: 'detail-body' });
  page.replaceChildren(bg, h('div', { class: 'detail-shade' }), h('div', { class: 'detail-top' }, info), body, streamsPanel);

  getLocalInfo(meta).then((fr) => {
    if (!fr || !document.body.contains(page)) return;
    const d = page.querySelector('.detail-desc');
    if (fr.overview && d) d.textContent = fr.overview;
  });

  getTrailer(meta).then((tr) => {
    if (!tr || !document.body.contains(page)) return;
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

  if (isSeries) body.append(episodes(meta, videos, (v) => openStreams(meta, v)));

  if (meta.links) {
    const similar = meta.links.filter((l) => l.category === 'Similar' || l.category === 'similar');
    if (similar.length) body.append(h('p', { class: 'muted small' }, 'Similaires : ', similar.map((l) => l.name).join(', ')));
  }

  function openStreams(meta, video) {
    page.classList.add('streams-open');
    renderStreams(streamsPanel, meta, video, () => page.classList.remove('streams-open'));
  }

  if (query.get('play') === '1') playMain();
  if (query.get('resume')) {
    const vid = query.get('resume');
    const v = videos.find((x) => x.id === vid) || null;
    openStreams(meta, v);
  }
}

function credits(meta) {
  const parts = [];
  const cast = meta.cast || (meta.credits_cast || []).map((c) => c.name);
  const director = meta.director || [];
  if (cast && cast.length) parts.push(h('div', {}, h('span', { class: 'muted' }, 'Avec : '), cast.slice(0, 6).join(', ')));
  if (director && director.length) parts.push(h('div', {}, h('span', { class: 'muted' }, 'Réalisation : '), [].concat(director).join(', ')));
  if (meta.writer && meta.writer.length) parts.push(h('div', {}, h('span', { class: 'muted' }, 'Scénario : '), [].concat(meta.writer).join(', ')));
  return parts.length ? h('div', { class: 'credits' }, parts) : null;
}

function episodes(meta, videos, onPick) {
  const seasons = [...new Set(videos.map((v) => v.season || 0))].sort((a, b) => (a === 0) - (b === 0) || a - b);
  let current = seasons.find((s) => s > 0) ?? seasons[0];
  const list = h('div', { class: 'episodes' });
  const select = h('div', { class: 'season-tabs' },
    seasons.map((s) => h('button', { class: 'chip', 'data-focus': '1', 'data-season': s, onclick: () => draw(s) }, s === 0 ? 'Bonus' : `Saison ${s}`))
  );
  function draw(s) {
    current = s;
    [...select.children].forEach((b) => b.classList.toggle('active', Number(b.dataset.season) === s));
    const eps = videos.filter((v) => (v.season || 0) === s).sort((a, b) => (a.episode || 0) - (b.episode || 0));
    list.replaceChildren(
      ...eps.map((v) => {
        const prog = state.progress[v.id];
        const released = v.released ? new Date(v.released) : null;
        const future = released && released > new Date();
        return h('button', { class: 'episode' + (future ? ' future' : ''), 'data-focus': '1', onclick: () => onPick(v) },
          h('div', { class: 'ep-thumb' },
            v.thumbnail ? h('img', { src: v.thumbnail, alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }) : null,
            h('span', { class: 'ep-num' }, v.episode ?? ''),
            prog ? h('div', { class: 'card-progress' }, h('i', { style: { width: Math.round((prog.pos / prog.dur) * 100) + '%' } })) : null
          ),
          h('div', { class: 'ep-text' },
            h('b', {}, v.name || v.title || `Épisode ${v.episode}`),
            released ? h('small', { class: 'muted' }, released.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })) : null,
            v.overview || v.description ? h('p', {}, v.overview || v.description) : null
          )
        );
      })
    );
  }
  draw(current);
  return h('section', { class: 'episodes-section' }, h('h2', {}, 'Épisodes'), select, list);
}

function parseQuality(s) {
  const t = `${s.name || ''} ${s.title || ''} ${s.description || ''}`;
  if (/2160|4k|uhd/i.test(t)) return '4K';
  if (/1080/.test(t)) return '1080p';
  if (/720/.test(t)) return '720p';
  if (/480|sd\b/i.test(t)) return 'SD';
  return '';
}

function renderStreams(panel, meta, video, onClose) {
  const videoId = video ? video.id : meta.id;
  const label = video ? `S${video.season} · E${video.episode}${video.name || video.title ? ' — ' + (video.name || video.title) : ''}` : meta.name;
  const list = h('div', { class: 'streams-list' });
  const status = h('div', { class: 'streams-status muted' }, 'Recherche des sources…');
  const filterBar = h('div', { class: 'stream-filters' });
  panel.replaceChildren(
    h('div', { class: 'streams-head' },
      h('div', {}, h('small', { class: 'muted' }, 'Sources'), h('h3', {}, label)),
      h('button', { class: 'round ghost', 'data-focus': '1', onclick: onClose, title: 'Fermer' }, icon('close'))
    ),
    filterBar,
    status,
    list
  );
  const all = [];
  let active = 'Toutes';
  const addons = enabledAddons();
  let pending = addons.filter((a) => (a.manifest.resources || []).some((r) => (typeof r === 'string' ? r : r.name) === 'stream')).length;
  if (!pending) {
    status.textContent = 'Aucun addon de sources installé (ex. AIOStreams, Torrentio…).';
    return;
  }

  function draw() {
    const qualities = ['Toutes', ...new Set(all.map((x) => x.q).filter(Boolean))];
    filterBar.replaceChildren(...qualities.map((q) => h('button', { class: 'chip' + (q === active ? ' active' : ''), 'data-focus': '1', onclick: () => { active = q; draw(); } }, q)));
    const shown = all.filter((x) => active === 'Toutes' || x.q === active);
    list.replaceChildren(
      ...shown.map(({ addon, s, q }) => {
        const playable = !!s.url || !!s.infoHash;
        const kind = s.url ? (s.behaviorHints && s.behaviorHints.notWebReady ? 'compat ?' : 'direct') : s.infoHash ? 'torrent' : s.ytId ? 'YouTube' : s.externalUrl ? 'lien' : '?';
        return h('button', { class: 'stream' + (playable ? '' : ' unplayable'), 'data-focus': '1', onclick: () => pick(addon, s) },
          h('div', { class: 'stream-name' }, (s.name || addon.manifest.name).split('\n').map((l) => h('span', {}, l))),
          h('div', { class: 'stream-title' }, (s.title || s.description || '').split('\n').filter(Boolean).map((l) => h('span', {}, l))),
          h('div', { class: 'stream-tags' }, q ? h('span', { class: 'pill' }, q) : null, h('span', { class: 'pill ghost' }, kind))
        );
      })
    );
  }

  function pick(addon, s) {
    if (s.url) {
      openPlayer({ meta, video, videoId, stream: s, addonName: addon.manifest.name });
    } else if (s.ytId) {
      trailerModal(s.ytId, true);
    } else if (s.externalUrl) {
      window.open(s.externalUrl, '_blank', 'noopener');
    } else if (s.infoHash) {
      playTorrent(addon, s);
    }
  }

  async function playTorrent(addon, s) {
    if (!(await serverAvailable(true))) {
      toast('Pour lire les torrents, lance Stremio (ou Stremio Service) sur ce PC : ClaudeFlix utilisera son serveur de streaming.', 7000);
      return;
    }
    toast('Préparation du torrent…', 2000);
    try {
      const url = await torrentUrl(s);
      openPlayer({ meta, video, videoId, stream: { ...s, url }, addonName: addon.manifest.name });
    } catch (e) {
      toast('Torrent impossible à démarrer : ' + e.message, 5000);
    }
  }

  fetchStreams(addons, meta.type, videoId, (addon, streams, err) => {
    pending--;
    streams.forEach((s) => all.push({ addon, s, q: parseQuality(s) }));
    const order = { '4K': 0, '1080p': 1, '720p': 2, SD: 3, '': 4 };
    all.sort((a, b) => (!!b.s.url - !!a.s.url) || order[a.q] - order[b.q]);
    if (err) console.warn('streams', addon.manifest.name, err);
    status.textContent = pending > 0 ? `Recherche des sources… (${all.length} trouvées)` : all.length ? `${all.length} sources` : 'Aucune source trouvée.';
    draw();
  });
}

export function trailerModal(ytId, sound = true) {
  const close = () => {
    m.remove();
    document.removeEventListener('keydown', onKey, true);
  };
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
      h('button', { class: 'round modal-close', onclick: close, 'data-focus': '1' }, icon('close'))
    )
  );
  document.body.append(m);
  document.addEventListener('keydown', onKey, true);
  m.querySelector('.modal-close').focus();
}

export { row };
