import { createRun, h, EASE } from '../lib.js';

const num = (label, def, min, max, step = 1) => ({ type: 'number', label, default: def, min, max, step });
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

// How the intro moves, named the way a person judges it rather than by curve.
const CURVES = {
  gentle: 'cubic-bezier(.25,.46,.45,.94)',
  even: EASE.out,
  sharp: EASE.inOut,
};
const easeParam = () => ({ type: 'select', label: 'Easing', default: 'even', options: Object.keys(CURVES) });
const curve = (p) => CURVES[p.easing] ?? CURVES.even;

export default function create() {
  return [
    {
      id: 'loader.letters', name: 'Letter-by-letter name', category: 'loader', kind: 'loader',
      minIntensity: 0.3, reduced: 'skip',
      params: {
        duration: num('Letter duration (ms)', 900, 300, 2000, 50),
        stagger: num('Stagger (ms)', 70, 20, 200, 5),
        hold: num('Hold (ms)', 600, 0, 2500, 50),
        easing: easeParam(),
      },
      apply(host, p, ctx) {
        const run = createRun();
        const name = host.dataset.name || '';
        const line = h('div', 'fx-l-line');
        line.setAttribute('role', 'img');
        line.setAttribute('aria-label', name);
        const chars = [...name].map((c) => { const s = h('span', 'fx-l-ch', c === ' ' ? ' ' : c); s.setAttribute('aria-hidden', 'true'); line.append(s); return s; });
        const sub = h('div', 'fx-l-sub', 'Portfolio');
        host.append(line, sub);
        const d = ctx.ms(p.duration); const st = ctx.ms(p.stagger);
        const done = (async () => {
          await Promise.all([
            ...chars.map((c, i) => run.play(c, [
              { transform: 'translate3d(0,130%,0)', opacity: 0 }, { transform: 'translate3d(0,0,0)', opacity: 1 },
            ], { duration: d, delay: i * st, easing: curve(p) })),
            run.play(sub, [{ opacity: 0 }, { opacity: 0.7 }], { duration: d, delay: chars.length * st * 0.6 }),
          ]);
          await run.wait(ctx.ms(p.hold));
          ctx.release();
          await run.play(host, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: ctx.ms(900), easing: EASE.inOut });
        })();
        return { done, cancel: () => run.cancel() };
      },
    },

    {
      id: 'loader.curtain', name: 'Curtain open', category: 'loader', kind: 'loader',
      minIntensity: 0.2, reduced: 'skip',
      params: {
        duration: num('Open duration (ms)', 1100, 400, 2500, 50),
        hold: num('Hold (ms)', 700, 0, 2500, 50),
        easing: easeParam(),
      },
      apply(host, p, ctx) {
        const run = createRun();
        host.classList.add('fx-loader--curtain');
        const top = h('div', 'fx-c-panel fx-c-top'); const bot = h('div', 'fx-c-panel fx-c-bot');
        const mark = h('div', 'fx-c-mark'); mark.setAttribute('aria-hidden', 'true');
        const initials = (host.dataset.name || '').split(/\s+/).map((w) => w[0]).join('');
        mark.append(h('span', 'fx-c-ini', initials), h('i', 'fx-c-line'));
        host.append(top, bot, mark);
        const line = mark.querySelector('.fx-c-line');
        const done = (async () => {
          await Promise.all([
            run.play(mark.firstChild, [{ opacity: 0, transform: 'translate3d(0,12px,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }], { duration: ctx.ms(800), easing: curve(p) }),
            run.play(line, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ctx.ms(900), easing: curve(p) }),
          ]);
          await run.wait(ctx.ms(p.hold));
          ctx.release();
          const d = ctx.ms(p.duration);
          await Promise.all([
            run.play(mark, [{ opacity: 1 }, { opacity: 0 }], { duration: d * 0.35 }),
            run.play(top, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-101%,0)' }], { duration: d, easing: EASE.inOut }),
            run.play(bot, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,101%,0)' }], { duration: d, easing: EASE.inOut }),
          ]);
        })();
        return { done, cancel: () => run.cancel() };
      },
    },

    {
      id: 'loader.lineDraw', name: 'Line draw', category: 'loader', kind: 'loader',
      minIntensity: 0.3, reduced: 'skip',
      params: {
        duration: num('Draw duration (ms)', 1600, 600, 4000, 50),
        hold: num('Hold (ms)', 500, 0, 2500, 50),
        easing: easeParam(),
      },
      apply(host, p, ctx) {
        const run = createRun();
        const name = host.dataset.name || '';
        const s = svg('svg', { viewBox: '0 0 360 220', class: 'fx-ld-svg', 'aria-hidden': 'true' });
        // original geometry: hairline frame, orbit circle, horizontal axis, diagonal tick
        const shapes = [
          svg('rect', { x: 20, y: 20, width: 320, height: 180, rx: 2 }),
          svg('circle', { cx: 180, cy: 100, r: 46 }),
          svg('path', { d: 'M20 100 H134 M226 100 H340' }),
          svg('path', { d: 'M148 134 L212 66' }),
        ];
        shapes.forEach((e) => { e.setAttribute('pathLength', '1'); e.setAttribute('class', 'fx-ld-stroke'); s.append(e); });
        const label = h('div', 'fx-ld-name', name);
        host.append(s, label);
        const done = (async () => {
          const d = ctx.ms(p.duration);
          await Promise.all([
            ...shapes.map((e, i) => run.play(e, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: d * 0.8, delay: i * d * 0.07, easing: curve(p) })),
            run.play(label, [{ opacity: 0, transform: 'translate3d(0,8px,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }], { duration: d * 0.6, delay: d * 0.4, easing: curve(p) }),
          ]);
          await run.wait(ctx.ms(p.hold));
          ctx.release();
          await run.play(host, [{ opacity: 1 }, { opacity: 0 }], { duration: ctx.ms(700), easing: 'ease-out' });
        })();
        return { done, cancel: () => run.cancel() };
      },
    },
  ];
}
