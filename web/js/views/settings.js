// Réglages : apparence, menu, accueil, cartes, catalogues, addons, données.
import {
  state, setSetting, emit, THEMES, FONTS, CARD_STYLES, allCatalogs, setCatalogPref, moveCatalog,
  exportData, importData, resetSettings, DEFAULT_ADDONS,
  listProfiles, switchProfile, createProfile, updateProfile, deleteProfile, PROFILE_COLORS,
} from '../store.js';
import { fetchManifest, normalizeManifestUrl, stremioLogin, stremioAddons, stremioLibrary } from '../stremio.js';
import { h, icon, toast, cardStyleOptions, go, isMobile, sheet } from '../ui.js';
import { catalogTitle } from './home.js';
import { testTmdbKey, clearTrailerCache } from '../trailers.js';
import { serverAvailable } from '../server.js';
import { EXTERNAL_APPS } from './player.js';

const TABS = [
  ['home', 'Accueil & menu'],
  ['look', 'Apparence'],
  ['catalogs', 'Catalogues'],
  ['addons', 'Addons'],
  ['player', 'Lecteur'],
  ['data', 'Données'],
  ['profiles', 'Profils'],
];

// Position de défilement des onglets, gardée d'un affichage à l'autre (sinon ils reviennent à gauche)
let tabsScroll = 0;

export function renderSettings(root, tab = 'home') {
  if (!TABS.some(([k]) => k === tab)) tab = 'home';
  const body = h('div', { class: 'settings-body' });
  const tabs = h('nav', { class: 'settings-tabs', onscroll: (e) => (tabsScroll = e.target.scrollLeft) },
    TABS.map(([k, l]) => h('a', { class: 'chip' + (k === tab ? ' active' : ''), href: `#/settings/${k}`, 'data-focus': '1', onclick: () => (tabsScroll = tabs.scrollLeft) }, l)));
  root.append(
    h('div', { class: 'page page-pad settings' },
      h('h1', { class: 'page-title' }, 'Réglages'),
      tabs,
      body
    )
  );
  tabs.scrollLeft = tabsScroll;
  requestAnimationFrame(() => {
    tabs.scrollLeft = tabsScroll;
    // l'onglet choisi reste visible, sans faire sauter la barre s'il l'est déjà
    const a = tabs.querySelector('.chip.active');
    if (a) {
      const tr = tabs.getBoundingClientRect();
      const ar = a.getBoundingClientRect();
      if (ar.left < tr.left) tabs.scrollLeft -= tr.left - ar.left + 16;
      else if (ar.right > tr.right) tabs.scrollLeft += ar.right - tr.right + 16;
      tabsScroll = tabs.scrollLeft;
    }
  });
  ({ look, home, player, catalogs, addons, data, profiles }[tab])(body);
}

// --- briques ---
function field(label, control, hint) {
  return h('label', { class: 'field' }, h('div', { class: 'field-label' }, h('span', {}, label), hint ? h('small', { class: 'muted' }, hint) : null), control);
}

function toggle(key, label, hint) {
  const input = h('input', { type: 'checkbox', checked: !!state.settings[key], onchange: (e) => setSetting(key, e.target.checked) });
  return h('label', { class: 'field switch-field', 'data-focus': '1', tabindex: '0', onkeydown: (e) => e.key === 'Enter' && input.click() },
    h('div', { class: 'field-label' }, h('span', {}, label), hint ? h('small', { class: 'muted' }, hint) : null),
    h('span', { class: 'switch' }, input, h('i'))
  );
}

function range(key, label, min, max, step, unit = '') {
  const out = h('output', {}, state.settings[key] + unit);
  const input = h('input', {
    type: 'range', min, max, step, value: state.settings[key], 'data-focus': '1',
    oninput: (e) => {
      out.textContent = e.target.value + unit;
      setSetting(key, Number(e.target.value));
    },
  });
  return field(label, h('div', { class: 'range' }, input, out));
}

function choice(key, label, options) {
  return field(label, h('div', { class: 'segmented' },
    Object.entries(options).map(([v, l]) => h('button', {
      class: state.settings[key] === v ? 'active' : '', 'data-focus': '1',
      onclick: (e) => {
        setSetting(key, v);
        [...e.currentTarget.parentElement.children].forEach((b) => b.classList.toggle('active', b === e.currentTarget));
      },
    }, l))
  ));
}

function section(title, ...children) {
  return h('section', { class: 'settings-section' }, h('h2', {}, title), ...children);
}

// --- onglets ---
function look(body) {
  // Trois thèmes, présentés comme des mini-écrans
  const swatches = h('div', { class: 'theme-cards' },
    Object.entries(THEMES).map(([k, t]) => h('button', {
      class: 'theme-card' + (state.settings.theme === k ? ' active' : ''), 'data-focus': '1',
      onclick: () => {
        setSetting('theme', k);
        setSetting('accent', '');
        if (t.font) setSetting('font', t.font);
        if (t.titleFont) setSetting('titleFont', t.titleFont);
        if (t.radius !== undefined) setSetting('radius', t.radius);
        if (t.tiles) setSetting('tileShape', t.tiles);
        setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 0);
      },
    },
      h('div', { class: 'tc-preview', style: { background: t.bg, color: t.text } },
        h('i', { class: 'tc-hero', style: { background: `linear-gradient(135deg, ${t.accent}55, transparent 70%), ${t.surface}` } }),
        h('i', { class: 'tc-title', style: { background: t.text } }),
        h('i', { class: 'tc-line', style: { background: t.muted } }),
        h('i', { class: 'tc-btn', style: { background: t.accent } }),
        h('span', { class: 'tc-row' }, [0, 1, 2, 3].map(() => h('i', { style: { background: t.surface } })))
      ),
      h('div', { class: 'tc-name' }, h('b', {}, t.name), h('small', { class: 'muted' }, k === 'netflix' ? 'Rouge, arrondi, cinéma' : k === 'moireLight' ? 'Crème, encre, techno' : 'Noir mat, monochrome, techno'))
    ))
  );
  const accent = h('input', { type: 'color', value: state.settings.accent || THEMES[state.settings.theme].accent, oninput: (e) => setSetting('accent', e.target.value) });
  body.append(
    section('Thème', swatches, field('Couleur d’accent', accent, 'Boutons, sélection, barre de progression')),
    section('Tuiles',
      choice('tileShape', 'Bords des tuiles', { chamfer: 'Biseautés (ciselés)', round: 'Arrondis' }),
      h('p', { class: 'muted small' }, 'Le thème choisit la forme par défaut : biseautée pour Moire, arrondie pour MoireFlix.'),
      range('radius', 'Arrondi (bords arrondis)', 0, 24, 1, ' px')
    ),
    section('Effets',
      toggle('animations', 'Animations', 'Zoom des cartes, transitions, logo vivant, fond animé'),
      toggle('blur', 'Effets de flou', 'Menu et panneaux translucides (à couper sur un appareil lent)')
    )
  );
}

function home(body) {
  const navPreview = (pos) =>
    h('div', { class: `nav-preview nav-preview-${pos}` }, h('i', { class: 'np-bar' }), h('i', { class: 'np-hero' }), h('i', { class: 'np-row' }), h('i', { class: 'np-row' }));
  const navChoice = h('div', { class: 'nav-choices' },
    [['top', 'En haut'], ['left', 'À gauche'], ['bottom', 'En bas']].map(([v, l]) => h('button', {
      class: 'nav-choice' + (state.settings.nav === v ? ' active' : ''), 'data-focus': '1',
      onclick: (e) => {
        setSetting('nav', v);
        [...navChoice.children].forEach((b) => b.classList.toggle('active', b === e.currentTarget));
      },
    }, navPreview(v), h('span', {}, l)))
  );
  body.append(
    section('Démarrage',
      toggle('intro', 'Animation au démarrage', 'Le logo apparaît pendant le chargement ; l’appli s’ouvre quand les catalogues sont prêts. Un toucher la passe.')
    ),
    section('Menu',
      isMobile() ? null : field('Position du menu', navChoice),
      toggle('navLabels', 'Texte sous les icônes', 'Désactivé : le menu n’affiche que les icônes'),
      choice('tvTab', 'Onglet TV', { auto: 'Automatique', on: 'Toujours', off: 'Masqué' }),
      h('p', { class: 'muted small' }, 'Automatique : l’onglet TV apparaît dès qu’un addon de chaînes (TvVoo…) est installé. '),
      h('a', { class: 'btn ghost', href: '#/tv?edit=1', 'data-focus': '1' }, icon('list'), ' Choisir les chaînes conservées')
    ),
    navOrderSection(),
    section('Header de l’accueil',
      toggle('hero', 'Afficher le header', 'Grand bandeau avec des propositions qui défilent'),
      range('heroInterval', 'Durée de chaque extrait / défilement', 10, 120, 5, ' s'),
      h('p', { class: 'muted small' }, 'Au repos, le header enchaîne les extraits. Dès qu’une tuile est sélectionnée, c’est son extrait qui passe ; le défilement reprend quelques secondes après avoir quitté les tuiles.'),
      toggle('heroTrailer', 'Bande-annonce en fond du header'),
      h('p', { class: 'muted small' }, 'Choisis les catalogues qui alimentent le header dans l’onglet Catalogues (étoile).')
    ),
    section('Aperçus façon Netflix',
      choice('previewMode', 'Quand une tuile est sélectionnée', { backdrop: 'Fond plein écran (TV)', popup: 'Carte agrandie' }),
      h('p', { class: 'muted small' }, 'Fond plein écran : le titre sélectionné au clavier, à la manette ou à la souris prend tout le haut de l’écran et sa bande-annonce démarre. Idéal avec une manette.'),
      toggle('focusTrailer', 'Lancer la bande-annonce de la tuile sélectionnée', 'Aussi en fond des fiches film/série'),
      range('trailerDelay', 'Délai avant la bande-annonce', 0.5, 5, 0.5, ' s'),
      toggle('trailerMuted', 'Couper le son des bandes-annonces', 'Désactivé = son toujours actif. Touche M (ou Y à la manette) pour couper l’extrait en cours')
    ),
    trailersSection(),
    section('Cartes',
      field('Style par défaut', h('select', { class: 'select', 'data-focus': '1', onchange: (e) => setSetting('cardStyle', e.target.value) }, cardStyleOptions(state.settings.cardStyle))),
      choice('cardSize', 'Taille', { S: 'Petite', M: 'Moyenne', L: 'Grande' }),
      toggle('showMore', 'Tuile « Voir + » en fin de rangée', 'Chaque rangée affiche 20 titres ; « Voir + » ouvre le catalogue complet'),
      h('p', { class: 'muted small' }, 'Chaque rangée peut avoir son propre style dans l’onglet Catalogues.')
    )
  );
}

// Ordre des icônes du menu (par exemple l'accueil au milieu)
const NAV_ITEMS = { '/': ['Accueil', 'home'], '/movies': ['Films', 'movie'], '/series': ['Séries', 'tv'], '/tv': ['TV', 'antenna'], '/search': ['Recherche', 'search'], '/library': ['Ma liste', 'list'], '/settings': ['Réglages', 'gear'] };
function navOrderSection() {
  const list = h('div', { class: 'nav-order' });
  const getOrder = () => {
    const o = (state.settings.navOrder || []).filter((p) => NAV_ITEMS[p]);
    Object.keys(NAV_ITEMS).forEach((p) => !o.includes(p) && o.push(p));
    return o;
  };
  const move = (i, d) => {
    const o = getOrder();
    const j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    setSetting('navOrder', o);
    draw(o[j]);
  };
  const draw = (focusPath) => {
    const o = getOrder();
    list.replaceChildren(...o.map((p, i) => h('div', { class: 'nav-order-item' },
      icon(NAV_ITEMS[p][1]), h('span', {}, NAV_ITEMS[p][0]),
      h('button', { class: 'round ghost', 'data-focus': '1', 'data-path': p + ':up', 'aria-label': 'Monter', disabled: i === 0, onclick: () => move(i, -1) }, icon('up')),
      h('button', { class: 'round ghost', 'data-focus': '1', 'data-path': p + ':down', 'aria-label': 'Descendre', disabled: i === o.length - 1, onclick: () => move(i, 1) }, icon('down')))));
    if (focusPath) list.querySelector(`[data-path="${focusPath}:up"]:not([disabled]), [data-path="${focusPath}:down"]`)?.focus();
  };
  draw();
  return section('Ordre du menu', h('p', { class: 'muted small' }, 'Monte ou descends les icônes : la première est à gauche (ou en haut). Par exemple, place l’accueil au milieu.'), list,
    h('button', { class: 'btn ghost', 'data-focus': '1', onclick: () => { setSetting('navOrder', ['/', '/movies', '/series', '/tv', '/search', '/library', '/settings']); draw(); } }, 'Ordre d’origine'));
}

function trailersSection() {
  const key = h('input', { class: 'input', type: 'password', placeholder: 'Clé API TMDB (v3) ou jeton de lecture (v4)', value: state.settings.tmdbKey, autocomplete: 'off', 'data-focus': '1' });
  const status = h('small', { class: 'muted' }, state.settings.tmdbKey ? 'Clé enregistrée.' : 'Sans clé : bandes-annonces Cinemeta (souvent en anglais).');
  const saveBtn = h('button', {
    class: 'btn', 'data-focus': '1',
    onclick: async () => {
      setSetting('tmdbKey', key.value.trim());
      clearTrailerCache();
      if (!key.value.trim()) return (status.textContent = 'Clé supprimée.');
      status.textContent = 'Vérification…';
      try {
        await testTmdbKey();
        status.textContent = 'Clé valide ✓ — bandes-annonces en français activées.';
      } catch (e) {
        status.textContent = 'Clé refusée par TMDB (' + e.message + ').';
      }
    },
  }, 'Enregistrer');
  return section('Bandes-annonces en français',
    field('Langue préférée', h('select', { class: 'select', 'data-focus': '1', onchange: (e) => { setSetting('trailerLang', e.target.value); clearTrailerCache(); } },
      [['fr', 'Français'], ['en', 'Anglais'], ['es', 'Espagnol'], ['de', 'Allemand'], ['it', 'Italien']].map(([v, l]) => h('option', { value: v, selected: state.settings.trailerLang === v }, l)))),
    h('p', { class: 'muted small' }, 'Les bandes-annonces en français viennent de TMDB. Colle ta clé API TMDB (themoviedb.org > Paramètres > API). Repli automatique sur l’anglais si aucune version française n’existe. La clé reste dans ce navigateur.'),
    h('div', { class: 'inline wrap' }, key, saveBtn),
    status
  );
}

// Ligne de réglage façon Nuvio : libellé, valeur actuelle, feuille de choix
function pickRow(label, key, options, title, hint) {
  const val = h('small', { class: 'muted' });
  const draw = () => { const o = options.find((x) => x.value === (state.settings[key] ?? options[0].value)); val.textContent = o ? o.label : ''; };
  const b = h('button', { class: 'pick-row', 'data-focus': '1', type: 'button', onclick: () => sheet({ title: title || label, options, value: state.settings[key] ?? options[0].value, onPick: (v) => { setSetting(key, v); draw(); b.dispatchEvent(new Event('picked')); } }) },
    h('span', { class: 'pr-text' }, h('span', {}, label), val, hint ? h('em', { class: 'muted' }, hint) : null), icon('right'));
  draw();
  return b;
}

function subtitlesSection() {
  const preview = h('div', { class: 'sub-preview' }, h('span', {}, 'Voici à quoi ressemblent les sous-titres.'));
  const drawPreview = () => {
    const st = state.settings;
    const sp = preview.firstChild;
    sp.style.fontSize = { s: '15px', m: '19px', l: '24px', xl: '30px' }[st.subSize || 'm'];
    sp.style.color = st.subColor || '#fff';
    sp.className = 'sub-' + (st.subStyle || 'shadow');
    preview.style.paddingBottom = (8 + (st.subPos ?? 2) * 8) + 'px';
  };
  const rows = [
    pickRow('Langue préférée', 'subLang', [
      { value: 'fre', label: 'Français' }, { value: 'eng', label: 'Anglais' }, { value: 'spa', label: 'Espagnol' }, { value: 'ger', label: 'Allemand' }, { value: 'ita', label: 'Italien' }, { value: 'por', label: 'Portugais' },
    ], 'Langue des sous-titres'),
    pickRow('Taille', 'subSize', [{ value: 's', label: 'Petite' }, { value: 'm', label: 'Moyenne' }, { value: 'l', label: 'Grande' }, { value: 'xl', label: 'Très grande' }], 'Taille du texte'),
    pickRow('Style', 'subStyle', [
      { value: 'shadow', label: 'Ombre portée', sub: 'Texte seul, ombré' },
      { value: 'outline', label: 'Contour', sub: 'Lisible sur les images claires' },
      { value: 'box', label: 'Fond noir', sub: 'Bandeau semi-transparent derrière le texte' },
    ], 'Style des sous-titres'),
    pickRow('Couleur', 'subColor', [{ value: '#ffffff', label: 'Blanc' }, { value: '#ffe14d', label: 'Jaune' }, { value: '#9ef0ff', label: 'Cyan' }], 'Couleur du texte'),
    pickRow('Position', 'subPos', [{ value: 0, label: 'Tout en bas' }, { value: 2, label: 'Basse' }, { value: 4, label: 'Moyenne' }, { value: 7, label: 'Haute' }], 'Hauteur des sous-titres'),
  ];
  rows.forEach((r) => r.addEventListener('picked', drawPreview));
  drawPreview();
  return section('Sous-titres',
    toggle('subAuto', 'Activer automatiquement', 'Charge les sous-titres dans la langue préférée dès qu’ils existent'),
    h('div', { class: 'pick-group' }, ...rows),
    preview,
    h('p', { class: 'muted small' }, 'Les sous-titres viennent des addons de sous-titres (OpenSubtitles…) : installe-en un dans l’onglet Addons.'));
}

function player(body) {
  const android = /Android/i.test(navigator.userAgent);
  const url = h('input', { class: 'input', type: 'url', value: state.settings.streamingServer, 'data-focus': '1' });
  const status = h('p', { class: 'small' }, 'Vérification…');
  const check = async () => {
    status.textContent = 'Vérification…';
    const ok = await serverAvailable(true);
    status.textContent = ok
      ? '✓ Serveur Stremio détecté : torrents et formats non pris en charge par le navigateur sont lisibles.'
      : '✗ Serveur introuvable. Lance l’application Stremio (ou Stremio Service) sur cet appareil, puis réessaie. Chrome peut demander d’autoriser l’accès au réseau local : accepte.';
  };
  const appRow = pickRow('Application externe', 'externalApp', EXTERNAL_APPS, 'Lecteur externe', android ? null : 'Sur ordinateur, Moire télécharge un fichier .m3u que VLC ou mpv ouvre.');
  const modeRow = pickRow('Lecteur', 'playerMode', [
    { value: 'internal', label: 'Interne', sub: 'Le lecteur de Moire' },
    { value: 'external', label: 'Externe', sub: android ? 'VLC, mpv, Just Player… installés sur le téléphone' : 'VLC ou mpv via un fichier .m3u' },
  ], 'Lecteur', 'Choisis quel lecteur gère les nouvelles lectures.');
  const syncApp = () => (appRow.hidden = (state.settings.playerMode || 'internal') !== 'external');
  modeRow.addEventListener('picked', syncApp);
  syncApp();
  body.append(
    section('Lecteur', h('div', { class: 'pick-group' }, modeRow, appRow)),
    section('Décodeur',
      h('div', { class: 'pick-group' }, pickRow('Moteur de lecture', 'playerEngine', [
        { value: 'auto', label: 'Auto', sub: 'Navigateur, puis conversion Stremio si le format ne passe pas' },
        { value: 'browser', label: 'Navigateur', sub: 'MP4, WebM, HLS, H.264 ; HEVC selon l’appareil' },
        { value: 'server', label: 'Conversion Stremio', sub: 'Toujours convertir (HEVC, DTS, TrueHD…) ; Stremio doit tourner sur cet appareil' },
      ], 'Moteur de lecture')),
      toggle('autoSwitch', 'Changer automatiquement de moteur en cas d’erreur', 'Passe à la conversion Stremio, puis propose un lecteur externe si la lecture échoue'),
      h('p', { class: 'muted small' }, 'Une webapp ne peut pas embarquer ExoPlayer, libmpv ou VLC comme Nuvio et Stremio : ce sont des bibliothèques natives. Moire lit ce que le navigateur sait décoder, convertit le reste avec le serveur Stremio, et peut tout envoyer à VLC ou mpv. L’APK ClaudeTV pourra intégrer ExoPlayer et libmpv directement.')
    ),
    subtitlesSection(),
    section('Serveur Stremio',
      toggle('useServer', 'Utiliser le serveur de streaming Stremio', 'Torrents et conversion des formats non lisibles'),
      field('Adresse du serveur', h('div', { class: 'inline' }, url, h('button', { class: 'btn', 'data-focus': '1', onclick: () => { setSetting('streamingServer', url.value.trim() || 'http://127.0.0.1:11470'); check(); } }, 'Tester'))),
      status,
      h('p', { class: 'muted small' }, 'Raccourcis : F plein écran · Espace pause · ← → ±10 s · Échap pour quitter. Au doigt : double toucher à gauche ou à droite pour ±10 s.')
    )
  );
  check();
}

function catalogs(body) {
  const list = h('div', { class: 'cat-list' });
  function draw() {
    const cats = allCatalogs();
    if (!cats.length) {
      list.replaceChildren(h('p', { class: 'muted' }, 'Aucun catalogue : ajoute ou active des addons.'));
      return;
    }
    list.replaceChildren(
      ...cats.map((c, i) =>
        h('div', { class: 'cat-item' + (c.enabled ? '' : ' off') },
          h('span', { class: 'switch' }, h('input', { type: 'checkbox', checked: c.enabled, 'data-focus': '1', onchange: (e) => { setCatalogPref(c.key, { enabled: e.target.checked }); draw(); } }), h('i')),
          h('div', { class: 'cat-name' }, h('b', {}, catalogTitle(c)), h('small', { class: 'muted' }, c.addon.manifest.name)),
          h('div', { class: 'cat-actions' },
            h('button', { class: 'round ghost' + (c.hero ? ' starred' : ''), title: 'Utiliser dans le header', 'data-focus': '1', onclick: () => { setCatalogPref(c.key, { hero: !c.hero }); draw(); } }, icon('star')),
            h('select', { class: 'select small', 'data-focus': '1', title: 'Style de la rangée', onchange: (e) => setCatalogPref(c.key, { style: e.target.value }) }, cardStyleOptions(c.style, true)),
            h('button', { class: 'round ghost', title: 'Monter', disabled: i === 0, 'data-focus': '1', onclick: () => { moveCatalog(c.key, -1); draw(); } }, icon('up')),
            h('button', { class: 'round ghost', title: 'Descendre', disabled: i === cats.length - 1, 'data-focus': '1', onclick: () => { moveCatalog(c.key, 1); draw(); } }, icon('down'))
          )
        )
      )
    );
  }
  draw();
  const setAll = (enabled) => {
    allCatalogs().forEach((c) => (state.catalogs[c.key] = { ...(state.catalogs[c.key] || {}), enabled }));
    emit('catalogs');
    draw();
    toast(enabled ? 'Tous les catalogues sont activés' : 'Tous les catalogues sont désactivés');
  };
  // Un bouton par addon pour n'activer que ses catalogues
  const byAddon = [...new Map(allCatalogs().map((c) => [c.addon.manifest.id, c.addon])).values()];
  body.append(section('Catalogues de l’accueil',
    h('p', { class: 'muted small' }, 'Interrupteur : afficher la rangée · ★ : l’utiliser dans le header · liste : style des tuiles · flèches : ordre.'),
    h('div', { class: 'inline wrap cat-bulk' },
      h('button', { class: 'btn', 'data-focus': '1', onclick: () => setAll(false) }, 'Tout désactiver'),
      h('button', { class: 'btn', 'data-focus': '1', onclick: () => setAll(true) }, 'Tout activer'),
      byAddon.length > 1 ? byAddon.map((a) => h('button', {
        class: 'chip', 'data-focus': '1',
        onclick: () => {
          allCatalogs().forEach((c) => (state.catalogs[c.key] = { ...(state.catalogs[c.key] || {}), enabled: c.addon.manifest.id === a.manifest.id }));
          emit('catalogs');
          draw();
          toast(`Seuls les catalogues de ${a.manifest.name} sont affichés`);
        },
      }, h('span', { class: 'muted' }, 'Seulement '), a.manifest.name)) : null
    ),
    list));
}

function addons(body) {
  const list = h('div', { class: 'addon-list' });
  const input = h('input', { class: 'input', type: 'url', placeholder: 'https://…/manifest.json', 'data-focus': '1' });
  const addBtn = h('button', { class: 'btn primary', 'data-focus': '1', onclick: () => add(input.value) }, icon('plus'), 'Ajouter');
  input.addEventListener('keydown', (e) => e.key === 'Enter' && add(input.value));

  async function add(url) {
    if (!url.trim()) return;
    addBtn.disabled = true;
    try {
      const norm = normalizeManifestUrl(url);
      const manifest = await fetchManifest(norm);
      if (!manifest.id) throw new Error('manifest invalide');
      const existing = state.addons.findIndex((a) => a.manifest.id === manifest.id);
      const entry = { url: norm, manifest, enabled: true };
      if (existing >= 0) state.addons[existing] = entry;
      else state.addons.push(entry);
      emit('addons');
      input.value = '';
      toast(`${manifest.name} ${existing >= 0 ? 'mis à jour' : 'ajouté'}`);
      draw();
    } catch (e) {
      toast('Impossible d’ajouter cet addon : ' + e.message, 5000);
    }
    addBtn.disabled = false;
  }

  function draw() {
    list.replaceChildren(
      ...state.addons.map((a, i) => {
        const res = (a.manifest.resources || []).map((r) => (typeof r === 'string' ? r : r.name));
        const tags = { catalog: 'Catalogues', meta: 'Fiches', stream: 'Sources', subtitles: 'Sous-titres' };
        return h('div', { class: 'addon' + (a.enabled ? '' : ' off') },
          a.manifest.logo ? h('img', { class: 'addon-logo', src: a.manifest.logo, alt: '', onerror: (e) => e.target.remove() }) : h('div', { class: 'addon-logo placeholder' }, icon('puzzle')),
          h('div', { class: 'addon-text' },
            h('b', {}, a.manifest.name, h('small', { class: 'muted' }, ' v' + (a.manifest.version || '?'))),
            h('p', { class: 'muted small' }, a.manifest.description || ''),
            h('div', { class: 'stream-tags' }, res.map((r) => (tags[r] ? h('span', { class: 'pill ghost' }, tags[r]) : null)))
          ),
          h('div', { class: 'addon-actions' },
            h('span', { class: 'switch', title: 'Activer' }, h('input', { type: 'checkbox', checked: a.enabled, 'data-focus': '1', onchange: (e) => { a.enabled = e.target.checked; emit('addons'); draw(); } }), h('i')),
            a.manifest.behaviorHints && a.manifest.behaviorHints.configurable
              ? h('a', { class: 'round ghost', title: 'Configurer', href: a.url.replace(/manifest\.json.*$/, 'configure'), target: '_blank', rel: 'noopener', 'data-focus': '1' }, icon('gear'))
              : null,
            h('button', { class: 'round ghost', title: 'Monter', disabled: i === 0, 'data-focus': '1', onclick: () => { [state.addons[i - 1], state.addons[i]] = [state.addons[i], state.addons[i - 1]]; emit('addons'); draw(); } }, icon('up')),
            h('button', { class: 'round ghost', title: 'Supprimer', 'data-focus': '1', onclick: () => { if (confirm(`Supprimer ${a.manifest.name} ?`)) { state.addons.splice(i, 1); emit('addons'); draw(); } } }, icon('trash'))
          )
        );
      })
    );
  }
  draw();

  // Import depuis Stremio : l'utilisateur saisit lui-même ses identifiants, ils ne sont pas enregistrés.
  const email = h('input', { class: 'input', type: 'email', placeholder: 'E-mail Stremio', autocomplete: 'username', 'data-focus': '1' });
  const pass = h('input', { class: 'input', type: 'password', placeholder: 'Mot de passe', autocomplete: 'current-password', 'data-focus': '1' });
  const withLib = h('input', { type: 'checkbox', checked: true });
  const importBtn = h('button', {
    class: 'btn', 'data-focus': '1',
    onclick: async () => {
      importBtn.disabled = true;
      try {
        const key = await stremioLogin(email.value, pass.value);
        const list = await stremioAddons(key);
        let n = 0;
        list.forEach((x) => {
          if (!x.url || !x.manifest || !x.manifest.id) return;
          if (x.url.startsWith('http://127.0.0.1') || x.manifest.id === 'org.stremio.local') return;
          const i = state.addons.findIndex((a) => a.manifest.id === x.manifest.id);
          const entry = { url: x.url, manifest: x.manifest, enabled: true };
          if (i >= 0) state.addons[i] = entry;
          else state.addons.push(entry);
          n++;
        });
        emit('addons');
        // Bibliothèque Stremio → Ma liste (sans écraser ce qui existe déjà)
        let nl = 0;
        if (withLib.checked) {
          try {
            (await stremioLibrary(key)).forEach((m) => {
              if (!state.library[m.id]) { state.library[m.id] = m; nl++; }
            });
            emit('library');
          } catch (e) { /* addons importés quand même */ }
        }
        pass.value = '';
        toast(`${n} addons${withLib.checked ? ` et ${nl} titres` : ''} importés depuis Stremio`);
        draw();
      } catch (e) {
        toast('Import impossible : ' + e.message, 5000);
      }
      importBtn.disabled = false;
    },
  }, 'Importer depuis Stremio');

  body.append(
    section('Addons installés', list),
    section('Ajouter un addon',
      h('p', { class: 'muted small' }, 'Colle l’URL du manifest (le lien « Installer » / « Copy link » de la page de configuration de l’addon : AIOStreams, OpenSubtitles, TvVoo…).'),
      h('div', { class: 'inline' }, input, addBtn),
      h('div', { class: 'inline wrap' },
        h('button', { class: 'chip', 'data-focus': '1', onclick: () => add(DEFAULT_ADDONS[0]) }, '+ Cinemeta'),
        h('button', { class: 'chip', 'data-focus': '1', onclick: () => add('https://opensubtitles-v3.strem.io/manifest.json') }, '+ OpenSubtitles v3'),
        h('a', { class: 'chip', href: 'https://aiostreams.elfhosted.com/stremio/configure', target: '_blank', rel: 'noopener', 'data-focus': '1' }, 'Configurer AIOStreams ↗')
      )
    ),
    section('Importer depuis mon compte Stremio',
      h('p', { class: 'muted small' }, 'Récupère d’un coup les addons de ton compte Stremio. Tes identifiants sont envoyés uniquement à Stremio et ne sont pas enregistrés.'),
      h('div', { class: 'inline wrap stremio-login' }, email, pass, importBtn),
      h('label', { class: 'check-line' }, withLib, h('span', {}, 'Importer aussi ma bibliothèque Stremio dans « Ma liste »'))
    )
  );
}

function data(body) {
  const file = h('input', {
    type: 'file', accept: 'application/json', hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        importData(await f.text());
        toast('Configuration importée');
        go('/');
      } catch (err) {
        toast('Import impossible : ' + err.message, 5000);
      }
    },
  });
  body.append(
    section('Sauvegarde',
      h('p', { class: 'muted small' }, 'Tout est stocké dans ce navigateur. Exporte ta configuration pour la retrouver sur un autre PC ou navigateur.'),
      h('div', { class: 'inline wrap' },
        h('button', {
          class: 'btn', 'data-focus': '1',
          onclick: () => {
            const a = h('a', { href: URL.createObjectURL(new Blob([exportData()], { type: 'application/json' })), download: 'moire-config.json' });
            document.body.append(a);
            a.click();
            a.remove();
          },
        }, 'Exporter'),
        h('button', { class: 'btn', 'data-focus': '1', onclick: () => file.click() }, 'Importer'),
        file
      )
    ),
    section('Réinitialiser',
      h('div', { class: 'inline wrap' },
        h('button', { class: 'btn', 'data-focus': '1', onclick: () => { resetSettings(); toast('Apparence réinitialisée'); go('/settings/data'); } }, 'Réglages par défaut'),
        h('button', {
          class: 'btn danger', 'data-focus': '1',
          onclick: () => {
            if (confirm('Effacer toute la configuration (addons, liste, progression) ?')) {
              localStorage.removeItem('claudetv.v1');
              location.hash = '#/';
              location.reload();
            }
          },
        }, 'Tout effacer')
      )
    ),
    section('À propos', h('p', { class: 'muted small' }, 'Moire — client d’addons Stremio. Ne fournit ni n’héberge aucun contenu : tout vient des addons que tu installes.'))
  );
}

// --- Profils ---
export function profileAvatar(p, cls = '') {
  return h('span', { class: 'avatar ' + cls, style: { '--pc': p.color } }, (p.name || '?').trim().charAt(0).toUpperCase());
}

function profiles(body) {
  const grid = h('div', { class: 'profile-grid' });
  const edit = (p) => {
    const name = h('input', { class: 'plain-input', type: 'text', value: p.name, maxlength: 20, placeholder: 'Nom du profil', 'aria-label': 'Nom du profil',
      onchange: (e) => { updateProfile(p.id, { name: e.target.value.trim() || 'Profil' }); draw(); } });
    const colors = h('div', { class: 'profile-colors' }, PROFILE_COLORS.map((c) => h('button', {
      class: 'pcolor' + (c === p.color ? ' active' : ''), style: { '--pc': c }, 'data-focus': '1', 'aria-label': 'Couleur',
      onclick: (e) => { updateProfile(p.id, { color: c }); colors.querySelectorAll('.pcolor').forEach((b) => b.classList.toggle('active', b === e.currentTarget)); draw(); },
    })));
    const isCur = p.id === state.profileId;
    let close = null;
    const actions = h('div', { class: 'sheet-actions' },
      isCur ? null : h('button', { class: 'btn primary', 'data-focus': '1', onclick: () => close().then(() => { switchProfile(p.id); go('#/settings/profiles'); }) }, 'Utiliser ce profil'),
      listProfiles().length > 1 ? h('button', { class: 'btn ghost danger', 'data-focus': '1', onclick: (e) => {
        if (e.currentTarget.dataset.sure) { close().then(() => { deleteProfile(p.id); draw(); }); return; }
        e.currentTarget.dataset.sure = '1';
        e.currentTarget.textContent = 'Confirmer la suppression';
      } }, 'Supprimer') : null
    );
    close = sheet({ title: isCur ? 'Profil actif' : 'Profil', content: h('div', { class: 'profile-sheet' }, profileAvatar(p, 'big'), name, colors, actions) });
  };
  const draw = () => {
    grid.replaceChildren(
      ...listProfiles().map((p) => h('button', { class: 'profile-tile' + (p.id === state.profileId ? ' current' : ''), 'data-focus': '1', onclick: () => edit(p) },
        profileAvatar(p), h('b', {}, p.name), h('small', { class: 'muted' }, p.id === state.profileId ? 'Actif' : 'Modifier'))),
      h('button', { class: 'profile-tile add', 'data-focus': '1', onclick: () => {
        const id = createProfile('Profil ' + (listProfiles().length + 1));
        draw();
        const p = listProfiles().find((x) => x.id === id);
        if (p) edit(p);
      } }, h('span', { class: 'avatar add' }, icon('plus')), h('b', {}, 'Ajouter'), h('small', { class: 'muted' }, 'Nouveau profil'))
    );
  };
  draw();
  body.append(
    section('Profils', h('p', { class: 'muted small' }, 'Touche un profil pour le renommer, changer sa couleur, l’utiliser ou le supprimer. Chaque profil garde ses réglages, sa liste et sa progression ; les addons sont partagés.'), grid,
      toggle('askProfile', 'Demander « Qui regarde ? » à l’ouverture', 'Uniquement s’il y a plusieurs profils')),
    section('Sauvegarde',
      h('p', { class: 'muted small' }, 'Les profils sont enregistrés dans ce navigateur, sur cet appareil. Ils ne passent ni par Stremio ni par Nuvio. Pour les garder ou les copier sur un autre appareil, exporte le fichier de configuration (il contient tous les profils) puis importe-le de l’autre côté.'),
      h('a', { class: 'btn ghost', href: '#/settings/data', 'data-focus': '1' }, 'Exporter / importer')
    )
  );
}
