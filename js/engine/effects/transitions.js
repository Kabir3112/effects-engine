import { createRun, h, EASE } from '../lib.js';

const num = (label, def, min, max, step = 1) => ({ type: 'number', label, default: def, min, max, step });

// Shared shell: show overlay, build one layer, hand the run to a phase function.
function transition(build) {
  return function apply(host, p, ctx) {
    const run = createRun();
    const layer = h('div', 'fx-t-layer');
    host.replaceChildren(layer);
    const handle = build({ host, layer, run, p, ctx });
    return {
      cancel: () => run.cancel(),
      async run(swap, release) {
        host.hidden = false;
        try { await handle(swap, release); } finally { host.hidden = true; host.replaceChildren(); }
      },
    };
  };
}

export default function create() {
  return [
    {
      id: 'transition.fade', name: 'Fade through', category: 'transition', kind: 'transition',
      minIntensity: 0, reduced: 'skip',
      params: { duration: num('Duration (ms)', 700, 200, 1800, 50) },
      apply: transition(({ layer, run, p, ctx }) => async (swap, release) => {
        layer.classList.add('fx-t-veil');
        const d = ctx.ms(p.duration) / 2;
        await run.play(layer, [{ opacity: 0 }, { opacity: 1 }], { duration: d, easing: 'ease-in' });
        await swap(); release();
        await run.play(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: d, easing: 'ease-out' });
      }),
    },

    {
      id: 'transition.wipe', name: 'Metal wipe', category: 'transition', kind: 'transition',
      minIntensity: 0.2, reduced: 'skip',
      params: {
        duration: num('Duration (ms)', 1100, 400, 2400, 50),
        direction: { type: 'select', label: 'Direction', default: 'left', options: ['left', 'right', 'up'] },
      },
      apply: transition(({ layer, run, p, ctx }) => async (swap, release) => {
        layer.classList.add('fx-t-wipe');
        const ax = p.direction === 'up' ? 'Y' : 'X';
        const from = p.direction === 'right' ? 101 : p.direction === 'up' ? 101 : -101;
        const t = (v) => ({ transform: `translate3d${ax === 'X' ? `(${v}%,0,0)` : `(0,${v}%,0)`}` });
        const d = ctx.ms(p.duration) / 2;
        await run.play(layer, [t(from), t(0)], { duration: d, easing: EASE.inOut });
        await swap(); release();
        await run.play(layer, [t(0), t(-from)], { duration: d, easing: EASE.inOut });
      }),
    },

    {
      id: 'transition.mask', name: 'Iris mask reveal', category: 'transition', kind: 'transition',
      minIntensity: 0.45, reduced: 'skip',
      params: { duration: num('Duration (ms)', 1300, 500, 2600, 50) },
      apply: transition(({ layer, run, p, ctx }) => async (swap, release) => {
        layer.classList.add('fx-t-iris');
        const W = innerWidth; const H = innerHeight;
        const o = ctx.origin ?? { x: W / 2, y: H / 2 };
        const R = Math.ceil(Math.hypot(Math.max(o.x, W - o.x), Math.max(o.y, H - o.y)));
        const c = (r, x, y) => ({ clipPath: `circle(${r}px at ${x}px ${y}px)` });
        const d = ctx.ms(p.duration) / 2;
        await run.play(layer, [c(0, o.x, o.y), c(R, o.x, o.y)], { duration: d, easing: EASE.inOut });
        await swap(); release();
        const Rc = Math.ceil(Math.hypot(W / 2, H / 2));
        await run.play(layer, [c(Rc, W / 2, H / 2), c(0, W / 2, H / 2)], { duration: d, easing: EASE.inOut });
      }),
    },
  ];
}
