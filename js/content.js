// The page's content model: every word a visitor can change, the defaults that
// make the page look finished on first load, and the painter that writes them
// into the markup.
//
// Emphasis: the house style sets accent words in italic serif (`<em>`). Panel
// fields are plain text, so emphasis is written as *asterisks* and parsed into
// real elements here. Nothing on this path ever touches innerHTML, so a value
// that arrives from the URL cannot introduce markup.

export const MAX_ITEMS = 6;
export const MAX_FACTS = 5;
export const MAX_BUTTONS = 3;
export const TEXT_MAX = 240;

/** Singular copy. Key order is the order used to pack the URL hash. */
export const TEXT_KEYS = [
  'brand', 'navHome', 'navWork',
  'heroEyebrow', 'heroName', 'heroLede',
  'statement', 'worksTitle',
  'ctaEyebrow', 'ctaHead',
  'footLeft', 'footRight',
  'workEyebrow', 'workHead', 'workFootRight',
  'loaderText',
];

export const DEFAULT_TEXT = {
  brand: 'M*S*',
  navHome: 'Index',
  navWork: 'Work',
  heroEyebrow: 'Visual director \u00b7 Lisbon',
  heroName: 'Mira *Solane*',
  heroLede: 'Quiet, deliberate images for people and brands who would rather be remembered than noticed.',
  statement: 'I make still images for restless people, and keep the *light* as honest as the day allowed.',
  worksTitle: 'Selected *work*',
  ctaEyebrow: 'Available from spring',
  ctaHead: 'Let\u2019s *begin*',
  footLeft: '\u00a9 Mira Solane',
  footRight: 'Built with the MYINTRODUCTION effects engine',
  workEyebrow: 'Archive',
  workHead: 'All *work*',
  workFootRight: 'Archive',
  loaderText: 'Mira Solane',
};

/** Labels and help for the panel, so the markup stays declarative. */
export const TEXT_FIELDS = {
  brand: { label: 'Brand mark', group: 'nav' },
  navHome: { label: 'Nav: first link', group: 'nav' },
  navWork: { label: 'Nav: second link', group: 'nav' },
  heroEyebrow: { label: 'Eyebrow', group: 'hero' },
  heroName: { label: 'Headline', group: 'hero' },
  heroLede: { label: 'Lede', group: 'hero', area: true },
  statement: { label: 'Statement', group: 'hero', area: true },
  worksTitle: { label: 'Work section heading', group: 'work' },
  ctaEyebrow: { label: 'Closing eyebrow', group: 'close' },
  ctaHead: { label: 'Closing headline', group: 'close' },
  footLeft: { label: 'Footer, left', group: 'close' },
  footRight: { label: 'Footer, right', group: 'close' },
  workEyebrow: { label: 'Archive eyebrow', group: 'archive' },
  workHead: { label: 'Archive headline', group: 'archive' },
  workFootRight: { label: 'Archive footer, right', group: 'archive' },
};

export const defaultItems = () => [
  { title: 'Salt & *Linen*', meta: 'Campaign, 2025. Studio and coast.', kind: 'Campaign' },
  { title: 'The Long *Room*', meta: 'Editorial series, 2024.', kind: 'Editorial' },
  { title: 'Night *Ledger*', meta: 'Personal project, ongoing.', kind: 'Personal' },
  { title: 'Paper *Weather*', meta: 'Book, 2023.', kind: 'Book' },
  { title: 'Quiet *Hours*', meta: 'Short film, 2022.', kind: 'Film' },
];

export const defaultFacts = () => [
  { text: 'Eleven years behind the lens', label: 'Experience' },
  { text: 'Forty-two commissions', label: 'Since 2018' },
  { text: 'Three continents, one *method*', label: 'Reach' },
];

export const defaultButtons = () => [{ label: 'View selected work', url: '' }];

/** How many of the work items the home view shows as cards. */
export const HOME_CARDS = 3;

// --- emphasis ---------------------------------------------------------------

/**
 * Write `raw` into `el`, turning *runs* into <em>. Built node by node: the text
 * only ever reaches the document through textContent, so markup in a value is
 * shown as the characters the visitor typed, never parsed.
 */
export function setRich(el, raw) {
  el.replaceChildren();
  const parts = String(raw ?? '').split('*');
  parts.forEach((part, i) => {
    if (!part) return;
    // Odd parts sit between a pair of asterisks.
    if (i % 2 && i < parts.length - 1) {
      const em = document.createElement('em');
      em.textContent = part;
      el.append(em);
    } else {
      el.append(document.createTextNode(i % 2 ? `*${part}` : part));
    }
  });
}

/** Plain reading of an emphasis string, for aria-labels and the document title. */
export const plain = (raw) => String(raw ?? '').replace(/\*/g, '');

// --- painting ---------------------------------------------------------------

const el = (tag, cls) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
};

/** Paint the singular fields into every [data-text] element. */
function paintText(text, root) {
  root.querySelectorAll('[data-text]').forEach((node) => {
    setRich(node, text[node.dataset.text] ?? '');
  });
}

/** Home view: one card per item, up to HOME_CARDS. */
function paintCards(items, host) {
  host.replaceChildren();
  items.slice(0, HOME_CARDS).forEach((it) => {
    const card = el('article', 'card');
    card.dataset.fx = 'surface.glass';
    const media = el('div', 'media');
    const layer = el('div', `layer g${(host.childElementCount % 3) + 1}`);
    layer.dataset.fx = 'scroll.parallax';
    media.append(layer);
    const h3 = el('h3');
    setRich(h3, it.title);
    const p = el('p');
    setRich(p, it.meta);
    card.append(media, h3, p);
    host.append(card);
  });
}

/** Work view: one row per item, numbered in order. */
function paintRows(items, host) {
  host.replaceChildren();
  items.forEach((it, i) => {
    const row = el('div', 'row');
    row.dataset.fx = 'surface.glass';
    const b = el('b');
    b.textContent = String(i + 1).padStart(2, '0');
    const h3 = el('h3');
    setRich(h3, it.title);
    const span = el('span');
    setRich(span, it.kind);
    row.append(b, h3, span);
    host.append(row);
  });
}

function paintFacts(facts, host) {
  host.replaceChildren();
  facts.forEach((f) => {
    const li = el('li');
    const txt = el('span', 'fact-t');
    setRich(txt, f.text);
    const small = el('small');
    setRich(small, f.label);
    li.append(txt, small);
    host.append(li);
  });
}

/**
 * Write the whole content model into the page. Always run this *before*
 * engine.refresh(): the split-text effect rewrites the innerHTML of its targets
 * and restores it on teardown, so painting has to happen while nothing is
 * applied.
 */
export function paint(content, root = document) {
  paintText(content.text, root);
  paintCards(content.items, root.querySelector('#cards'));
  paintRows(content.items, root.querySelector('#rows'));
  paintFacts(content.facts, root.querySelector('#facts'));
  document.title = `${plain(content.text.heroName) || 'Portfolio'} \u2014 interface effects`;
  const loader = root.querySelector('#fx-loader');
  if (loader) loader.dataset.name = plain(content.text.loaderText);
}
