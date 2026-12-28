// URL-hash serialisation for the whole configuration.
//
// Everything is packed into short keys and only written when it differs from the
// default, so an untouched page carries no hash at all. Reading is defensive:
// every value is clamped to a range or checked against an allow-list, and text
// is only ever handed back as a plain string for textContent. Nothing here can
// produce markup, a script or a URL scheme the page has not approved.
//
//   t   singular copy, in TEXT_KEYS order, "~"-joined
//   w   work items, "title|meta|kind" per item, "~"-joined
//   f   facts, "text|label" per fact, "~"-joined
//   b   buttons, "label|url" per button, "~"-joined
//   p   dragged positions, "id,x,y" per component, "!"-joined
//   th  theme          ad/al  accent per theme (hex, no "#")
//   sp  spacing        hw     line weight      ts  type scale
//   pr  preset         in     intensity       rm  reduced-motion mode
//   fx  which effects are on, as a bitfield in registry order (base 36)
//   lp  loader pace    le  loader easing      lb  loader background (hex)
//   la  loader uses the accent colour         ls  loader shows a skip control

import {
  TEXT_KEYS, DEFAULT_TEXT, defaultItems, defaultFacts, defaultButtons,
  MAX_ITEMS, MAX_FACTS, MAX_BUTTONS, TEXT_MAX,
} from './content.js';
import { PRESETS } from './engine/index.js';

export const SPACINGS = ['tight', 'normal', 'airy'];
export const PACES = ['brisk', 'normal', 'slow'];
export const EASES = ['gentle', 'even', 'sharp'];
export const THEMES = ['dark', 'light'];
export const RM_MODES = ['system', 'on', 'off'];

export const POS_IDS = ['ht', 'b0', 'b1', 'b2'];

export const LOOK_DEFAULTS = {
  theme: 'dark',
  accentDark: '#c9ccd2',
  accentLight: '#98742a',
  spacing: 'normal',
  hair: 1,
  type: 1,
};

export const LOADER_DEFAULTS = {
  pace: 'normal',
  ease: 'even',
  bg: '',        // empty = the page's own background
  accent: false,
  skip: true,
};

/** Separators are structural, so they are stripped rather than escaped. */
export const clean = (s) => String(s ?? '').replace(/[|~!]/g, '').slice(0, TEXT_MAX);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, a, b, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) ? clamp(n, a, b) : dflt;
};
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
const hex = (v, dflt) => (/^[0-9a-f]{6}$/i.test(String(v ?? '')) ? `#${String(v).toLowerCase()}` : dflt);

const rows = (s, max) => String(s ?? '').split('~').slice(0, max).map((r) => r.split('|'));

// --- defaults ---------------------------------------------------------------

/** A complete, untouched configuration. Fresh copies: callers mutate these. */
export function defaultState() {
  return {
    text: { ...DEFAULT_TEXT },
    items: defaultItems(),
    facts: defaultFacts(),
    buttons: defaultButtons(),
    pos: {},
    look: { ...LOOK_DEFAULTS },
    loader: { ...LOADER_DEFAULTS },
  };
}

// --- reading ----------------------------------------------------------------

/**
 * Parse the hash into { state, engine } where `engine` is a partial config for
 * the effects engine (preset, intensity, reducedMotion, effects).
 * `fxIds` is the registry's id order, which fixes the meaning of the bitfield.
 */
export function readHash(fxIds, hash = location.hash) {
  const state = defaultState();
  const engine = {};
  let p;
  try { p = new URLSearchParams(hash.replace(/^#/, '')); } catch { return { state, engine }; }

  if (p.has('t')) {
    const vals = String(p.get('t')).split('~');
    TEXT_KEYS.forEach((k, i) => {
      if (i >= vals.length || vals[i] === '') return;           // untouched: keep the default
      // A ":" prefix marks a value the visitor set, so a field they emptied
      // on purpose comes back empty instead of reverting to the default.
      state.text[k] = clean(vals[i].startsWith(':') ? vals[i].slice(1) : vals[i]);
    });
  }
  if (p.has('w')) {
    const list = rows(p.get('w'), MAX_ITEMS)
      .map((r) => ({ title: clean(r[0]), meta: clean(r[1]), kind: clean(r[2]) }))
      .filter((it) => it.title || it.meta || it.kind);
    if (list.length) state.items = list;
  }
  if (p.has('f')) {
    state.facts = rows(p.get('f'), MAX_FACTS)
      .map((r) => ({ text: clean(r[0]), label: clean(r[1]) }))
      .filter((f) => f.text || f.label);
  }
  if (p.has('b')) {
    state.buttons = rows(p.get('b'), MAX_BUTTONS)
      .map((r) => ({ label: clean(r[0]), url: clean(r[1]) }))
      .filter((b) => b.label || b.url);
  }
  if (p.has('p')) {
    for (const part of String(p.get('p')).split('!')) {
      const m = /^([a-z0-9]{2}),(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(part);
      if (!m || !POS_IDS.includes(m[1])) continue;
      // The hero copy is offset from where the layout put it, so it may be
      // negative; a button's position is a corner inside the hero, so it is not.
      const lo = m[1] === 'ht' ? -100 : 0;
      state.pos[m[1]] = [clamp(+m[2], lo, 100), clamp(+m[3], lo, 100)];
    }
  }

  const L = state.look;
  L.theme = pick(p.get('th'), THEMES, L.theme);
  L.accentDark = hex(p.get('ad'), L.accentDark);
  L.accentLight = hex(p.get('al'), L.accentLight);
  L.spacing = pick(p.get('sp'), SPACINGS, L.spacing);
  if (p.has('hw')) L.hair = num(p.get('hw'), 0.5, 2, L.hair);
  if (p.has('ts')) L.type = num(p.get('ts'), 0.85, 1.3, L.type);

  const D = state.loader;
  D.pace = pick(p.get('lp'), PACES, D.pace);
  D.ease = pick(p.get('le'), EASES, D.ease);
  if (p.has('lb')) D.bg = hex(p.get('lb'), '');
  if (p.has('la')) D.accent = p.get('la') === '1';
  if (p.has('ls')) D.skip = p.get('ls') === '1';

  if (p.has('pr')) engine.preset = p.get('pr');
  if (p.has('in')) engine.intensity = num(p.get('in'), 0, 1, 0.5);
  if (p.has('rm')) engine.reducedMotion = pick(p.get('rm'), RM_MODES, 'system');
  if (p.has('fx')) {
    const bits = parseInt(String(p.get('fx')), 36);
    if (Number.isFinite(bits) && bits >= 0) {
      engine.effects = {};
      fxIds.forEach((id, i) => { engine.effects[id] = { enabled: Boolean(bits & (1 << i)) }; });
    }
  }
  return { state, engine };
}

// --- writing ----------------------------------------------------------------

const packRows = (list, keys) => list.map((o) => keys.map((k) => clean(o[k])).join('|')).join('~');

/** An empty slot means "still the default"; ":" marks a value that was set. */
function packText(text) {
  const vals = TEXT_KEYS.map((k) => (text[k] === DEFAULT_TEXT[k] ? '' : `:${clean(text[k])}`));
  while (vals.length && vals[vals.length - 1] === '') vals.pop();
  return vals.join('~');
}

export function writeHash(state, config, fxIds) {
  const p = new URLSearchParams();
  const put = (k, v, dflt) => { if (v !== dflt) p.set(k, String(v)); };

  const t = packText(state.text);
  if (t) p.set('t', t);

  const w = packRows(state.items, ['title', 'meta', 'kind']);
  if (w !== packRows(defaultItems(), ['title', 'meta', 'kind'])) p.set('w', w);
  const f = packRows(state.facts, ['text', 'label']);
  if (f !== packRows(defaultFacts(), ['text', 'label'])) p.set('f', f);
  const b = packRows(state.buttons, ['label', 'url']);
  if (b !== packRows(defaultButtons(), ['label', 'url'])) p.set('b', b);

  const pos = POS_IDS.filter((id) => state.pos[id])
    .map((id) => `${id},${state.pos[id][0].toFixed(1)},${state.pos[id][1].toFixed(1)}`)
    .join('!');
  if (pos) p.set('p', pos);

  const L = state.look;
  put('th', L.theme, LOOK_DEFAULTS.theme);
  put('ad', L.accentDark.slice(1), LOOK_DEFAULTS.accentDark.slice(1));
  put('al', L.accentLight.slice(1), LOOK_DEFAULTS.accentLight.slice(1));
  put('sp', L.spacing, LOOK_DEFAULTS.spacing);
  put('hw', L.hair, LOOK_DEFAULTS.hair);
  put('ts', L.type, LOOK_DEFAULTS.type);

  const D = state.loader;
  put('lp', D.pace, LOADER_DEFAULTS.pace);
  put('le', D.ease, LOADER_DEFAULTS.ease);
  if (D.bg) p.set('lb', D.bg.slice(1));
  put('la', D.accent ? '1' : '0', '0');
  put('ls', D.skip ? '1' : '0', '1');

  put('pr', config.preset, 'soft');
  // The preset carries its own intensity; only a departure from it is worth a key.
  put('in', +config.intensity.toFixed(2), PRESETS[config.preset]?.intensity ?? 0.5);
  put('rm', config.reducedMotion, 'system');
  // A named preset already implies its effect set; only a custom mix needs bits.
  if (config.preset === 'custom') {
    let bits = 0;
    fxIds.forEach((id, i) => { if (config.effects[id]?.enabled) bits |= (1 << i); });
    p.set('fx', bits.toString(36));
  }

  const s = p.toString();
  history.replaceState(null, '', s ? `#${s}` : location.pathname + location.search);
}
