// Page wiring. Holds the configuration, paints it into the markup, drives the
// effects engine, and hands the panel the handful of callbacks it needs.
//
// The configuration lives in one `state` object that is only ever mutated in
// place, never replaced: the panel captures references into it (state.look,
// state.loader, the lists) when it is built.
import { createEngine, PRESETS } from './engine/index.js';
import { paint } from './content.js';
import { readHash, writeHash, defaultState } from './hashstate.js';
import { createPanel } from './panel.js';

const $ = (s, r = document) => r.querySelector(s);
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
const root = document.documentElement;

const hero = $('.hero');
const heroText = $('#hero-text');
const ctaHost = $('#hero-cta');
const loaderHost = $('#fx-loader');

const SPACING = { tight: 0.62, normal: 1, airy: 1.5 };
const PACE = { brisk: 0.6, normal: 1, slow: 1.6 };

const engine = createEngine({}, { loaderHost, transitionHost: $('#fx-transition') });
const fxIds = engine.registry.all().map((d) => d.id);
const loaderDefs = engine.registry.byKind('loader');

// --- state ------------------------------------------------------------------
const state = defaultState();

/** Copy `next` over `state` without breaking any reference the panel holds. */
function adoptState(next) {
  Object.assign(state.text, next.text);
  Object.assign(state.look, next.look);
  Object.assign(state.loader, next.loader);
  state.items.splice(0, state.items.length, ...next.items);
  state.facts.splice(0, state.facts.length, ...next.facts);
  state.buttons.splice(0, state.buttons.length, ...next.buttons);
  for (const k of Object.keys(state.pos)) delete state.pos[k];
  Object.assign(state.pos, next.pos);
}

/** Push a parsed hash into the state and the engine. */
function adoptHash() {
  const { state: next, engine: cfg } = readHash(fxIds);
  adoptState(next);
  // Start from a named preset so the effect set is fully defined, then layer on
  // whatever the hash states. Anything the hash leaves out goes back to its
  // default, so a link always describes the page completely.
  engine.setPreset(cfg.preset && cfg.preset !== 'custom' ? cfg.preset : 'soft');
  const patch = {
    loaderSkip: state.loader.skip,
    reducedMotion: cfg.reducedMotion ?? 'system',
  };
  if (cfg.effects) { patch.preset = 'custom'; patch.effects = cfg.effects; }
  else if (cfg.preset === 'custom') patch.preset = 'custom';
  if ('intensity' in cfg) patch.intensity = cfg.intensity;
  engine.setConfig(patch, 'hash');
}

const commit = () => writeHash(state, engine.config, fxIds);

// --- page look ----------------------------------------------------------------
function applyLook() {
  const L = state.look;
  root.dataset.theme = L.theme;
  root.style.setProperty('--accent', L.theme === 'light' ? L.accentLight : L.accentDark);
  root.style.setProperty('--sp', String(SPACING[L.spacing] ?? 1));
  root.style.setProperty('--hair-w', `${L.hair}px`);
  root.style.setProperty('--ts', String(L.type));
}

/** Loader options the visitor set, translated into engine params and CSS. */
function applyLoader() {
  const D = state.loader;
  loaderHost.dataset.accent = D.accent ? '1' : '';
  if (D.bg) root.style.setProperty('--fx-loader-bg', D.bg);
  else root.style.removeProperty('--fx-loader-bg');
  const effects = {};
  for (const def of loaderDefs) {
    effects[def.id] = {
      params: {
        duration: Math.round(def.params.duration.default * PACE[D.pace]),
        hold: Math.round(def.params.hold.default * PACE[D.pace]),
        easing: D.ease,
      },
    };
  }
  engine.setConfig({ effects, loaderSkip: D.skip }, 'loader');
}

// --- link safety ---------------------------------------------------------------
// Only http, https and mailto ever reach an href, and the scheme is read off a
// parsed URL rather than sniffed from the raw string.
const OK_SCHEMES = ['http:', 'https:', 'mailto:'];
function safeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return { href: '', bad: false };
  let u = null;
  try { u = new URL(s); } catch { /* fall through to the bare-host guess */ }
  if (!u) {
    try { u = new URL(`https://${s}`); } catch { return { href: '', bad: true }; }
  }
  if (!OK_SCHEMES.includes(u.protocol)) return { href: '', bad: true };
  return { href: u.href, bad: false };
}

// --- the configured buttons ------------------------------------------------------
const heroButtons = () => [...ctaHost.querySelectorAll('.hero-btn')];

function renderButtons() {
  ctaHost.replaceChildren();
  state.buttons.forEach((b, i) => {
    const { href } = safeUrl(b.url);
    // Without a link it is still a control, so it stays keyboard reachable.
    const node = document.createElement(href ? 'a' : 'button');
    if (href) {
      node.href = href;
      if (href.startsWith('http')) { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    } else {
      node.type = 'button';
    }
    node.className = 'btn hero-btn';
    node.dataset.id = `b${i}`;
    node.dataset.fx = 'hover.magnetic surface.sheen';
    node.draggable = false;
    node.title = 'Drag to place, double-click to reset';
    node.append(document.createTextNode(b.label || 'Button'));
    const arrow = document.createElement('span');
    arrow.textContent = '\u2192';
    arrow.setAttribute('aria-hidden', 'true');
    node.append(arrow);
    ctaHost.append(node);
  });
  placeButtons();
}

/** A button sits in the hero's flow until it has been dragged somewhere. */
function placeButtons() {
  for (const node of heroButtons()) {
    const p = state.pos[node.dataset.id];
    node.classList.toggle('is-placed', Boolean(p));
    node.style.left = p ? `${p[0]}%` : '';
    node.style.top = p ? `${p[1]}%` : '';
  }
}

/** The hero copy keeps a percentage offset so it survives a resize. */
function placeHeroText() {
  const p = state.pos.ht;
  if (!p) {
    heroText.style.removeProperty('--hero-dx');
    heroText.style.removeProperty('--hero-dy');
    return;
  }
  const r = hero.getBoundingClientRect();
  heroText.style.setProperty('--hero-dx', `${(p[0] / 100 * r.width).toFixed(1)}px`);
  heroText.style.setProperty('--hero-dy', `${(p[1] / 100 * r.height).toFixed(1)}px`);
}

// --- render ---------------------------------------------------------------------
let textTimer = 0;
/** Paint, then re-apply effects. Order matters: the split-text effect rewrites
 *  its target's innerHTML, so the copy has to be in place before it runs. */
function repaint({ quiet = false } = {}) {
  paint(state);
  renderButtons();
  engine.refresh({ quiet });
  placeHeroText();
}
const repaintSoon = () => {
  clearTimeout(textTimer);
  textTimer = setTimeout(() => { repaint({ quiet: true }); commit(); }, 160);
};

// --- view router (two "pages", to exercise the page transitions) -------------------
let view = 'home';
let dragged = false; // a drag that ends on a link must not follow it
function showView(name) {
  view = name;
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${name}`; });
  document.querySelectorAll('.site-head nav [data-nav]').forEach((b) => {
    if (b.dataset.nav === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}
document.addEventListener('pointerdown', () => { dragged = false; });
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-nav]');
  if (!t) return;
  e.preventDefault();
  if (dragged) { dragged = false; return; }
  if (t.dataset.nav === view) return;
  engine.navigate(() => showView(t.dataset.nav), { origin: { x: e.clientX, y: e.clientY } });
});

// --- dragging: the hero copy and each button --------------------------------------
let drag = null;

function beginDrag(e, node, kind) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const hr = hero.getBoundingClientRect();
  const nr = node.getBoundingClientRect();
  drag = {
    id: e.pointerId, node, kind, hr,
    x0: e.clientX, y0: e.clientY,
    left: nr.left - hr.left, top: nr.top - hr.top,
    w: nr.width, h: nr.height,
    ox: state.pos.ht ? state.pos.ht[0] / 100 * hr.width : 0,
    oy: state.pos.ht ? state.pos.ht[1] / 100 * hr.height : 0,
    moved: false,
  };
  node.setPointerCapture(e.pointerId);
}

// A touch screen needs the finger for scrolling, so dragging is a pointer-only
// affordance there. The CSS gives these elements touch-action: auto under the
// same query; both must agree or a drag would start that the page then scrolls.
const coarse = matchMedia('(pointer: coarse)');

hero.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && coarse.matches) return;
  // The magnetic effect pads each button with a zone that overhangs it, so that
  // the pull starts early. Only the button itself may start a drag.
  if (e.target.classList?.contains('fx-mag-zone')) return;
  const btn = e.target.closest('.hero-btn');
  if (btn) { beginDrag(e, btn, 'btn'); return; }
  if (e.target.closest('#hero-text')) beginDrag(e, heroText, 'text');
});

hero.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0;
  const dy = e.clientY - drag.y0;
  if (!drag.moved) {
    // A small threshold leaves a plain click free to follow the link.
    if (Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    dragged = true;
    drag.node.classList.add('is-drag');
  }
  const { hr } = drag;
  if (drag.kind === 'btn') {
    const x = clampN(drag.left + dx, 0, Math.max(0, hr.width - drag.w));
    const y = clampN(drag.top + dy, 0, Math.max(0, hr.height - drag.h));
    state.pos[drag.node.dataset.id] = [x / hr.width * 100, y / hr.height * 100];
    placeButtons();
  } else {
    // Clamped so the copy cannot be dragged out of the hero.
    const x = clampN(drag.ox + dx, -drag.left + drag.ox, hr.width - drag.w - drag.left + drag.ox);
    const y = clampN(drag.oy + dy, -drag.top + drag.oy, hr.height - drag.h - drag.top + drag.oy);
    state.pos.ht = [x / hr.width * 100, y / hr.height * 100];
    placeHeroText();
  }
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.node.hasPointerCapture(drag.id)) drag.node.releasePointerCapture(drag.id);
  const was = drag;
  drag = null;
  if (!was.moved) return;
  was.node.classList.remove('is-drag');
  commit();
  // Cleared after the click event, which arrives once the pointer is released.
  setTimeout(() => { dragged = false; }, 0);
}
hero.addEventListener('pointerup', endDrag);
hero.addEventListener('pointercancel', endDrag);
hero.addEventListener('click', (e) => {
  if (dragged && e.target.closest('.hero-btn')) e.preventDefault();
});
hero.addEventListener('dblclick', (e) => {
  const btn = e.target.closest('.hero-btn');
  const id = btn ? btn.dataset.id : (e.target.closest('#hero-text') ? 'ht' : '');
  if (!id) return;
  e.preventDefault();
  delete state.pos[id];
  placeButtons();
  placeHeroText();
  commit();
});

addEventListener('resize', placeHeroText, { passive: true });

// --- panel ------------------------------------------------------------------------
const ui = createPanel({
  state,
  engine,
  panel: $('#panel'),
  safeUrl,
  effectDefs: engine.registry.all(),
  presetKeys: Object.keys(PRESETS),
  presetLabels: Object.values(PRESETS).map((p) => p.label),
  loaderIds: loaderDefs.map((d) => d.id),
  loaderNames: ['Letters', 'Curtain', 'Line draw'],
  currentLoader: () => loaderDefs.find((d) => engine.config.effects[d.id]?.enabled)?.id ?? 'none',
  setLoader(v) {
    if (v !== 'none') { engine.setEnabled(v, true); return; }
    const effects = {};
    for (const d of loaderDefs) effects[d.id] = { enabled: false };
    engine.setConfig({ preset: 'custom', effects }, 'toggle');
  },
  changedText: repaintSoon,
  changedButtons: repaintSoon,
  changedLook: () => { applyLook(); ui.sync(); commit(); },
  changedLoader: () => { applyLoader(); ui.sync(); },
  replay() {
    if (view !== 'home') showView('home');
    engine.intro();
  },
  reset() {
    adoptState(defaultState());
    engine.setPreset('soft');
    applyLook();
    applyLoader();
    ui.rebuildLists();
    repaint();
    ui.sync();
    commit();
  },
});

// Every engine change re-syncs the controls and re-writes the hash, so the panel
// and the URL always agree with what is actually running.
engine.on('change', () => { ui.sync(); commit(); });

// A link pasted into an already-open tab should apply. writeHash uses
// replaceState, which fires no hashchange, so this cannot loop.
addEventListener('hashchange', () => {
  adoptHash();
  applyLook();
  applyLoader();
  ui.rebuildLists();
  repaint();
  ui.sync();
});

// --- boot ---------------------------------------------------------------------------
adoptHash();
applyLook();
applyLoader();
ui.rebuildLists();
paint(state);
renderButtons();
ui.sync();
commit();
engine.mount();
placeHeroText();
