// The Effects Studio panel.
//
// Every control on the page lives in here; nothing on the page itself is
// editable in place. The panel now carries about fifty controls, so it is split
// into four tabs (Content, Style, Motion, Loader) and the long content lists sit
// inside <details> groups that start closed. One tab's worth of controls is what
// a visitor meets at a time.
//
// Lists are rebuilt only when their length changes, so typing never loses focus.

import {
  TEXT_FIELDS, MAX_ITEMS, MAX_FACTS, MAX_BUTTONS, TEXT_MAX,
} from './content.js';
import { SPACINGS, PACES, EASES, clean } from './hashstate.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/** Which singular fields belong to which disclosure, and in what order. */
const GROUPS = [
  { id: 'nav', title: 'Navigation', keys: ['brand', 'navHome', 'navWork'] },
  { id: 'hero', title: 'Hero & statement', keys: ['heroEyebrow', 'heroName', 'heroLede', 'statement'], open: true },
  { id: 'close', title: 'Closing & footer', keys: ['ctaEyebrow', 'ctaHead', 'footLeft', 'footRight'] },
  { id: 'archive', title: 'Archive view', keys: ['workEyebrow', 'workHead', 'workFootRight'] },
];

const TABS = [
  { id: 'content', label: 'Content' },
  { id: 'style', label: 'Style' },
  { id: 'motion', label: 'Motion' },
  { id: 'loader', label: 'Loader' },
];

const CAT_LABEL = {
  transition: 'Page transitions (one active)',
  scroll: 'Scroll',
  hover: 'Hover / cursor',
  surface: 'Surfaces',
};
// Loaders are chosen on the Loader tab, so they are not repeated here.
const CAT_ORDER = ['transition', 'scroll', 'hover', 'surface'];

/**
 * @param host  { state, engine, panel, safeUrl, changed* callbacks }
 */
export function createPanel(host) {
  const { state, engine, panel } = host;

  // --- shell ---------------------------------------------------------------
  panel.replaceChildren();
  const head = el('div', 'p-head');
  const title = el('strong', null, 'Effects Studio');
  const toggle = el('button', 'p-toggle');
  toggle.type = 'button';
  toggle.id = 'p-collapse';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'p-body');
  head.append(title, toggle);

  const body = el('div', 'p-body');
  body.id = 'p-body';

  const tablist = el('div', 'p-tabs');
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Panel sections');
  const panes = {};
  const tabBtns = {};
  for (const t of TABS) {
    const b = el('button', 'p-tab', t.label);
    b.type = 'button';
    b.id = `tab-${t.id}`;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', `pane-${t.id}`);
    b.setAttribute('aria-selected', String(t.id === 'content'));
    b.tabIndex = t.id === 'content' ? 0 : -1;
    tablist.append(b);
    tabBtns[t.id] = b;

    const pane = el('div', 'p-pane');
    pane.id = `pane-${t.id}`;
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', `tab-${t.id}`);
    if (t.id !== 'content') pane.hidden = true;
    panes[t.id] = pane;
  }
  body.append(tablist, panes.content, panes.style, panes.motion, panes.loader);
  panel.append(head, body);

  function selectTab(id) {
    for (const t of TABS) {
      const on = t.id === id;
      tabBtns[t.id].setAttribute('aria-selected', String(on));
      tabBtns[t.id].tabIndex = on ? 0 : -1;
      panes[t.id].hidden = !on;
    }
  }
  tablist.addEventListener('click', (e) => {
    const b = e.target.closest('.p-tab');
    if (b) selectTab(b.id.replace('tab-', ''));
  });
  tablist.addEventListener('keydown', (e) => {
    const i = TABS.findIndex((t) => tabBtns[t.id] === document.activeElement);
    if (i < 0) return;
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(i + step + TABS.length) % TABS.length];
    selectTab(next.id);
    tabBtns[next.id].focus();
  });

  toggle.addEventListener('click', () => {
    const collapsed = panel.classList.toggle('is-collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? 'Customise this page' : 'Hide';
  });
  toggle.textContent = 'Customise this page';

  // --- small builders ------------------------------------------------------
  function textField(key, def, onChange) {
    const wrap = el('div', 'p-field');
    const id = `f-${key}`;
    const label = el('label', null, def.label);
    label.htmlFor = id;
    const input = def.area ? el('textarea', 'p-input') : el('input', 'p-input');
    if (!def.area) input.type = 'text';
    else input.rows = 2;
    input.id = id;
    input.maxLength = TEXT_MAX;
    input.autocomplete = 'off';
    input.value = state.text[key] ?? '';
    input.addEventListener('input', () => {
      state.text[key] = clean(input.value);
      onChange();
    });
    wrap.append(label, input);
    return { wrap, input };
  }

  /** A labelled segmented control. `get`/`set` read and write the live value. */
  function segment(labelText, values, labels, get, set) {
    const wrap = el('div', 'p-field');
    const lblId = `l-${labelText.replace(/\W+/g, '-').toLowerCase()}`;
    const lbl = el('div', 'p-label', labelText);
    lbl.id = lblId;
    const seg = el('div', 'seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-labelledby', lblId);
    const btns = values.map((v, i) => {
      const b = el('button', null, labels[i]);
      b.type = 'button';
      b.dataset.v = v;
      seg.append(b);
      return b;
    });
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) set(b.dataset.v);
    });
    wrap.append(lbl, seg);
    return { wrap, sync: () => btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === get()))) };
  }

  function slider(labelText, { min, max, step }, get, set, format) {
    const wrap = el('div', 'p-field');
    const id = `s-${labelText.replace(/\W+/g, '-').toLowerCase()}`;
    const lbl = el('label', 'p-label');
    lbl.htmlFor = id;
    lbl.append(document.createTextNode(labelText));
    const out = el('span');
    lbl.append(out);
    const input = el('input');
    input.type = 'range';
    input.id = id;
    Object.assign(input, { min, max, step });
    input.addEventListener('input', () => set(+input.value));
    wrap.append(lbl, input);
    return {
      wrap,
      sync: () => {
        if (document.activeElement !== input) input.value = String(get());
        out.textContent = format(get());
      },
    };
  }

  function checkRow(labelText, get, set) {
    const row = el('label', 'fx-row');
    const box = el('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => set(box.checked));
    row.append(box, el('span', 'name', labelText));
    return { row, sync: () => { box.checked = get(); } };
  }

  const syncers = [];

  // --- CONTENT tab ---------------------------------------------------------
  const hint = el('p', 'p-note', 'Wrap a word in *asterisks* to set it in italic serif, the way the headline does.');
  panes.content.append(hint);

  const details = (title, open) => {
    const d = el('details', 'p-group');
    d.open = !!open;
    d.append(el('summary', null, title));
    panes.content.append(d);
    return d;
  };

  for (const g of GROUPS) {
    const d = details(g.title, g.open);
    for (const key of g.keys) {
      d.append(textField(key, TEXT_FIELDS[key], host.changedText).wrap);
    }
  }

  // Buttons ------------------------------------------------------------------
  const btnGroup = details('Buttons');
  const btnList = el('div', 'p-list');
  const addBtn = el('button', 'p-btn', '+ Add button');
  addBtn.type = 'button';
  addBtn.addEventListener('click', () => {
    if (state.buttons.length >= MAX_BUTTONS) return;
    state.buttons.push({ label: 'Learn more', url: '' });
    buildButtonRows();
    host.changedButtons();
  });
  btnGroup.append(
    btnList,
    el('p', 'p-note', 'Buttons start in a row under the headline. Drag one anywhere in the hero; double-click to send it back.'),
    addBtn,
  );

  function buildButtonRows() {
    btnList.replaceChildren();
    state.buttons.forEach((b, i) => {
      const row = el('div', 'p-row-card');

      const label = el('input', 'p-input');
      label.type = 'text';
      label.value = b.label;
      label.maxLength = TEXT_MAX;
      label.placeholder = 'Label';
      label.setAttribute('aria-label', `Button ${i + 1} label`);
      label.addEventListener('input', () => {
        state.buttons[i].label = clean(label.value);
        host.changedButtons();
      });

      const kill = el('button', 'kill', '\u00d7');
      kill.type = 'button';
      kill.setAttribute('aria-label', `Remove button ${i + 1}`);
      kill.addEventListener('click', () => {
        state.buttons.splice(i, 1);
        for (let k = i; k < MAX_BUTTONS; k++) delete state.pos[`b${k}`];
        buildButtonRows();
        host.changedButtons();
      });

      const url = el('input', 'p-input url');
      url.type = 'text';
      url.value = b.url;
      url.maxLength = TEXT_MAX;
      url.placeholder = 'example.com';
      url.setAttribute('aria-label', `Button ${i + 1} link`);
      const err = el('p', 'p-note err', 'Only http, https and mailto links can be used.');
      err.hidden = !host.safeUrl(b.url).bad;
      url.addEventListener('input', () => {
        state.buttons[i].url = clean(url.value);
        err.hidden = !host.safeUrl(state.buttons[i].url).bad;
        host.changedButtons();
      });

      row.append(label, kill, url, err);
      btnList.append(row);
    });
    addBtn.hidden = state.buttons.length >= MAX_BUTTONS;
  }
  buildButtonRows();

  // Work items ---------------------------------------------------------------
  const workGroup = details('Work');
  workGroup.append(textField('worksTitle', TEXT_FIELDS.worksTitle, host.changedText).wrap);
  const itemList = el('div', 'p-list');
  const addItem = el('button', 'p-btn', '+ Add project');
  addItem.type = 'button';
  addItem.addEventListener('click', () => {
    if (state.items.length >= MAX_ITEMS) return;
    state.items.push({ title: 'New *project*', meta: 'Describe it here.', kind: 'Project' });
    buildItemRows();
    host.changedText();
  });
  workGroup.append(
    itemList,
    el('p', 'p-note', 'The first three appear as cards on the index; all of them list in the archive.'),
    addItem,
  );

  const FIELDS_ITEM = [
    ['title', 'Title'],
    ['meta', 'Card description'],
    ['kind', 'Archive label'],
  ];

  function buildItemRows() {
    itemList.replaceChildren();
    state.items.forEach((it, i) => {
      const d = el('details', 'p-sub');
      const sum = el('summary');
      sum.textContent = `${String(i + 1).padStart(2, '0')} \u00b7 ${it.title.replace(/\*/g, '') || 'Untitled'}`;
      d.append(sum);
      for (const [key, labelText] of FIELDS_ITEM) {
        const wrap = el('div', 'p-field');
        const id = `item-${i}-${key}`;
        const lbl = el('label', null, labelText);
        lbl.htmlFor = id;
        const input = el('input', 'p-input');
        input.type = 'text';
        input.id = id;
        input.maxLength = TEXT_MAX;
        input.value = it[key];
        input.addEventListener('input', () => {
          state.items[i][key] = clean(input.value);
          if (key === 'title') sum.textContent = `${String(i + 1).padStart(2, '0')} \u00b7 ${state.items[i].title.replace(/\*/g, '') || 'Untitled'}`;
          host.changedText();
        });
        wrap.append(lbl, input);
        d.append(wrap);
      }
      const kill = el('button', 'p-btn', 'Remove project');
      kill.type = 'button';
      kill.disabled = state.items.length <= 1;
      kill.addEventListener('click', () => {
        state.items.splice(i, 1);
        buildItemRows();
        host.changedText();
      });
      d.append(kill);
      itemList.append(d);
    });
    addItem.hidden = state.items.length >= MAX_ITEMS;
  }
  buildItemRows();

  // Facts --------------------------------------------------------------------
  const factGroup = details('Facts');
  const factList = el('div', 'p-list');
  const addFact = el('button', 'p-btn', '+ Add fact');
  addFact.type = 'button';
  addFact.addEventListener('click', () => {
    if (state.facts.length >= MAX_FACTS) return;
    state.facts.push({ text: 'Something worth *saying*', label: 'Label' });
    buildFactRows();
    host.changedText();
  });
  factGroup.append(factList, addFact);

  function buildFactRows() {
    factList.replaceChildren();
    state.facts.forEach((f, i) => {
      const row = el('div', 'p-row-card');
      const text = el('input', 'p-input');
      text.type = 'text';
      text.value = f.text;
      text.maxLength = TEXT_MAX;
      text.placeholder = 'Fact';
      text.setAttribute('aria-label', `Fact ${i + 1}`);
      text.addEventListener('input', () => { state.facts[i].text = clean(text.value); host.changedText(); });

      const kill = el('button', 'kill', '\u00d7');
      kill.type = 'button';
      kill.setAttribute('aria-label', `Remove fact ${i + 1}`);
      kill.addEventListener('click', () => { state.facts.splice(i, 1); buildFactRows(); host.changedText(); });

      const label = el('input', 'p-input url');
      label.type = 'text';
      label.value = f.label;
      label.maxLength = TEXT_MAX;
      label.placeholder = 'Side label';
      label.setAttribute('aria-label', `Fact ${i + 1} side label`);
      label.addEventListener('input', () => { state.facts[i].label = clean(label.value); host.changedText(); });

      row.append(text, kill, label);
      factList.append(row);
    });
    addFact.hidden = state.facts.length >= MAX_FACTS;
  }
  buildFactRows();

  // --- STYLE tab -----------------------------------------------------------
  const L = state.look;
  const themeSeg = segment('Theme', ['dark', 'light'], ['Dark', 'Light'],
    () => L.theme, (v) => { L.theme = v; host.changedLook(); });
  panes.style.append(themeSeg.wrap);
  syncers.push(themeSeg.sync);

  const accWrap = el('div', 'p-field');
  const accLabel = el('label', 'p-label', 'Accent colour');
  accLabel.htmlFor = 'accent';
  const accent = el('input');
  accent.type = 'color';
  accent.id = 'accent';
  accent.addEventListener('input', () => {
    if (L.theme === 'light') L.accentLight = accent.value;
    else L.accentDark = accent.value;
    host.changedLook();
  });
  accWrap.append(accLabel, accent, el('p', 'p-note', 'Each theme keeps its own accent.'));
  panes.style.append(accWrap);
  syncers.push(() => { accent.value = L.theme === 'light' ? L.accentLight : L.accentDark; });

  const spaceSeg = segment('Spacing', SPACINGS, ['Tight', 'Normal', 'Airy'],
    () => L.spacing, (v) => { L.spacing = v; host.changedLook(); });
  panes.style.append(spaceSeg.wrap);
  syncers.push(spaceSeg.sync);

  const hairSlider = slider('Line weight', { min: 0.5, max: 2, step: 0.25 },
    () => L.hair, (v) => { L.hair = v; host.changedLook(); }, (v) => `${v}px`);
  panes.style.append(hairSlider.wrap);
  syncers.push(hairSlider.sync);

  const typeSlider = slider('Type scale', { min: 0.85, max: 1.3, step: 0.01 },
    () => L.type, (v) => { L.type = v; host.changedLook(); }, (v) => `${v.toFixed(2)}\u00d7`);
  panes.style.append(typeSlider.wrap);
  syncers.push(typeSlider.sync);

  // --- MOTION tab ----------------------------------------------------------
  const presetSeg = segment('Preset', host.presetKeys, host.presetLabels,
    () => engine.config.preset, (v) => engine.setPreset(v));
  panes.motion.append(presetSeg.wrap);
  syncers.push(presetSeg.sync);
  const presetNote = el('p', 'p-note');
  panes.motion.append(presetNote);
  syncers.push(() => { presetNote.textContent = engine.config.preset === 'custom' ? 'Custom mix.' : ''; });

  const intSlider = slider('Intensity', { min: 0, max: 1, step: 0.01 },
    () => engine.config.intensity, (v) => engine.setIntensity(v), (v) => v.toFixed(2));
  panes.motion.append(
    intSlider.wrap,
    el('p', 'p-note', 'Scales durations, distances and which effects switch on. 0 = fully static.'),
  );
  syncers.push(intSlider.sync);

  const reduceRow = checkRow('Reduce motion',
    () => engine.reduced, (on) => engine.setReducedMotion(on ? 'on' : 'off'));
  panes.motion.append(reduceRow.row);
  syncers.push(reduceRow.sync);

  panes.motion.append(el('div', 'p-label', 'Effects'));
  const fxList = el('div', 'p-list');
  panes.motion.append(fxList);
  const fxBoxes = new Map();
  for (const cat of CAT_ORDER) {
    const defs = host.effectDefs.filter((d) => d.category === cat);
    if (!defs.length) continue;
    fxList.append(el('div', 'p-cat', CAT_LABEL[cat]));
    for (const def of defs) {
      const row = el('label', 'fx-row');
      const box = el('input');
      box.type = 'checkbox';
      box.addEventListener('change', () => engine.setEnabled(def.id, box.checked));
      row.append(box, el('span', 'name', def.name));
      fxList.append(row);
      fxBoxes.set(def.id, box);
    }
  }
  syncers.push(() => {
    for (const [id, box] of fxBoxes) box.checked = Boolean(engine.config.effects[id]?.enabled);
  });

  // --- LOADER tab ----------------------------------------------------------
  const D = state.loader;
  const loaderSeg = segment('Loading screen', [...host.loaderIds, 'none'],
    [...host.loaderNames, 'None'],
    () => host.currentLoader(), (v) => host.setLoader(v));
  panes.loader.append(loaderSeg.wrap);
  syncers.push(loaderSeg.sync);

  panes.loader.append(textField('loaderText', { label: 'Loader text' }, () => {
    host.changedText();
  }).wrap);

  const paceSeg = segment('How long it runs', PACES, ['Brisk', 'Normal', 'Slow'],
    () => D.pace, (v) => { D.pace = v; host.changedLoader(); });
  panes.loader.append(paceSeg.wrap);
  syncers.push(paceSeg.sync);

  const easeSeg = segment('How it moves', EASES, ['Gentle', 'Even', 'Sharp'],
    () => D.ease, (v) => { D.ease = v; host.changedLoader(); });
  panes.loader.append(easeSeg.wrap);
  syncers.push(easeSeg.sync);

  const bgWrap = el('div', 'p-field');
  const bgLabel = el('label', 'p-label', 'Background');
  bgLabel.htmlFor = 'loader-bg';
  const bg = el('input');
  bg.type = 'color';
  bg.id = 'loader-bg';
  bg.addEventListener('input', () => { D.bg = bg.value; host.changedLoader(); });
  const bgClear = el('button', 'p-btn', 'Match the page');
  bgClear.type = 'button';
  bgClear.addEventListener('click', () => { D.bg = ''; host.changedLoader(); });
  bgWrap.append(bgLabel, bg, bgClear);
  panes.loader.append(bgWrap);
  syncers.push(() => {
    bg.value = D.bg || (L.theme === 'light' ? '#f6f1e6' : '#0a0a0b');
    bgClear.hidden = !D.bg;
  });

  const accentRow = checkRow('Use the accent colour',
    () => D.accent, (on) => { D.accent = on; host.changedLoader(); });
  panes.loader.append(accentRow.row);
  syncers.push(accentRow.sync);

  const skipRow = checkRow('Offer a skip control',
    () => engine.config.loaderSkip, (on) => { D.skip = on; engine.setLoaderSkip(on); });
  panes.loader.append(skipRow.row);
  syncers.push(skipRow.sync);

  const replay = el('button', 'p-btn', '\u21bb Replay');
  replay.type = 'button';
  replay.addEventListener('click', host.replay);
  const replayRow = el('div', 'p-row');
  replayRow.append(replay);
  panes.loader.append(replayRow);

  // --- footer --------------------------------------------------------------
  const foot = el('div', 'p-foot');
  const copy = el('button', 'p-btn', 'Copy link');
  copy.type = 'button';
  const copyNote = el('span', 'p-note');
  copyNote.setAttribute('role', 'status');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copyNote.textContent = 'Link copied.';
    } catch {
      copyNote.textContent = 'Copy the address bar instead.';
    }
    setTimeout(() => { copyNote.textContent = ''; }, 2600);
  });
  const reset = el('button', 'p-btn', 'Reset');
  reset.type = 'button';
  reset.addEventListener('click', host.reset);
  foot.append(copy, reset, copyNote);
  body.append(foot);

  return {
    sync() { syncers.forEach((fn) => fn()); },
    /** Rebuild the list rows after the state was replaced wholesale. */
    rebuildLists() {
      buildButtonRows();
      buildItemRows();
      buildFactRows();
      panel.querySelectorAll('.p-input').forEach((input) => {
        const key = input.id.startsWith('f-') ? input.id.slice(2) : '';
        if (key && key in state.text && document.activeElement !== input) input.value = state.text[key];
      });
    },
  };
}
