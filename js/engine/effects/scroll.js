import { createRun, onceVisible, h, clamp, EASE } from '../lib.js';

const num = (label, def, min, max, step = 1) => ({ type: 'number', label, default: def, min, max, step });

/** Is any part of `el` in the viewport right now? */
function onScreen(el) {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < (innerHeight || 0);
}

function splitNode(node, mode, units) {
  [...node.childNodes].forEach((ch) => {
    if (ch.nodeType === 3) {
      const frag = document.createDocumentFragment();
      ch.textContent.split(/(\s+)/).forEach((tok) => {
        if (!tok) return;
        if (/^\s+$/.test(tok)) { frag.append(' '); return; }
        const word = h('span', 'fx-word');
        word.setAttribute('aria-hidden', 'true');
        const inner = h('span', 'fx-word-in');
        if (mode === 'chars') {
          [...tok].forEach((c) => { const s = h('span', 'fx-char', c); inner.append(s); units.push(s); });
        } else { inner.textContent = tok; units.push(inner); }
        word.append(inner);
        frag.append(word);
      });
      ch.replaceWith(frag);
    } else if (ch.nodeType === 1) splitNode(ch, mode, units);
  });
}

export default function create() {
  // shared parallax state (per engine)
  const items = new Map();
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = innerHeight;
    items.forEach((it, el) => {
      if (!it.visible) return;
      const r = el.parentElement.getBoundingClientRect();
      const c = r.top + r.height / 2 - vh / 2;
      const shift = clamp(-c * it.speed, -it.max, it.max);
      el.style.transform = `translate3d(0,${shift.toFixed(1)}px,0)`;
    });
  };
  const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };

  return [
    {
      id: 'scroll.reveal', name: 'Fade reveal', category: 'scroll', kind: 'persistent',
      minIntensity: 0, reduced: 'skip',
      params: {
        duration: num('Duration (ms)', 900, 200, 2000, 50),
        distance: num('Distance (px)', 28, 0, 120),
        stagger: num('Stagger (ms)', 90, 0, 300, 10),
        children: { type: 'string', label: 'Child selector', default: '' },
      },
      apply(el, p, ctx) {
        // A content edit leaves what is already on screen alone (see Engine.ctx).
        if (ctx.quiet && onScreen(el)) return;
        const targets = p.children ? [...el.querySelectorAll(p.children)] : [el];
        const dist = ctx.px(p.distance);
        const clear = (t) => { t.style.opacity = ''; t.style.transform = ''; };
        targets.forEach((t) => { t.style.opacity = '0'; if (dist) t.style.transform = `translate3d(0,${dist}px,0)`; });
        const run = createRun();
        const stop = onceVisible(el, async () => {
          await ctx.gate();
          if (run.dead) return;
          targets.forEach((t, i) => {
            run.play(t, [
              { opacity: 0, transform: `translate3d(0,${dist}px,0)` },
              { opacity: 1, transform: 'translate3d(0,0,0)' },
            ], { duration: ctx.ms(p.duration), delay: i * ctx.ms(p.stagger), easing: EASE.out, release: true })
              .then(() => { if (!run.dead) clear(t); });
          });
        });
        return () => { stop(); run.cancel(); targets.forEach(clear); };
      },
    },

    {
      id: 'scroll.split', name: 'Text split reveal', category: 'scroll', kind: 'persistent',
      minIntensity: 0.3, reduced: 'skip',
      params: {
        mode: { type: 'select', label: 'Split by', default: 'words', options: ['words', 'chars'] },
        duration: num('Duration (ms)', 1000, 300, 2000, 50),
        stagger: num('Stagger (ms)', 55, 5, 200, 5),
      },
      apply(el, p, ctx) {
        if (ctx.quiet && onScreen(el)) return;
        const original = el.innerHTML;
        const hadLabel = el.hasAttribute('aria-label');
        if (!hadLabel) el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
        const units = [];
        splitNode(el, p.mode, units);
        units.forEach((u) => { u.style.transform = 'translate3d(0,115%,0)'; u.style.opacity = '0'; });
        const run = createRun();
        const stop = onceVisible(el, async () => {
          await ctx.gate();
          if (run.dead) return;
          const st = p.mode === 'chars' ? ctx.ms(p.stagger) * 0.45 : ctx.ms(p.stagger);
          units.forEach((u, i) => run.play(u, [
            { transform: 'translate3d(0,115%,0)', opacity: 0 }, { transform: 'translate3d(0,0,0)', opacity: 1 },
          ], { duration: ctx.ms(p.duration), delay: i * st, easing: EASE.out }));
        });
        return () => {
          stop(); run.cancel();
          el.innerHTML = original;
          if (!hadLabel) el.removeAttribute('aria-label');
        };
      },
    },

    {
      id: 'scroll.parallax', name: 'Parallax layer', category: 'scroll', kind: 'persistent',
      minIntensity: 0.5, reduced: 'skip',
      params: {
        speed: num('Speed', 0.12, 0, 0.5, 0.01),
        max: num('Max shift (px)', 90, 0, 240, 5),
      },
      init() {
        addEventListener('scroll', schedule, { passive: true });
        addEventListener('resize', schedule, { passive: true });
      },
      destroy() {
        removeEventListener('scroll', schedule);
        removeEventListener('resize', schedule);
        items.clear();
      },
      apply(el, p, ctx) {
        // The element is a layer inside a clipped container; it is moved, the container is the reference.
        const it = { speed: p.speed * ctx.px(1), max: ctx.px(p.max), visible: false };
        items.set(el, it);
        const io = new IntersectionObserver(([e]) => { it.visible = e.isIntersecting; schedule(); }, { rootMargin: '20% 0px' });
        io.observe(el.parentElement);
        schedule();
        return () => { io.disconnect(); items.delete(el); el.style.transform = ''; };
      },
    },
  ];
}
