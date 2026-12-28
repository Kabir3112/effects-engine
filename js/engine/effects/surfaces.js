import { h, EASE } from '../lib.js';

const num = (label, def, min, max, step = 1) => ({ type: 'number', label, default: def, min, max, step });

export default function create() {
  return [
    {
      id: 'surface.sheen', name: 'Metallic sheen', category: 'surface', kind: 'persistent',
      minIntensity: 0.25, reduced: 'static',
      params: {
        trigger: { type: 'select', label: 'Trigger', default: 'loop', options: ['loop', 'hover'] },
        period: num('Loop period (ms)', 4200, 1500, 9000, 100),
        angle: num('Angle (deg)', 105, 60, 120, 1),
      },
      apply(el, p, ctx) {
        el.classList.add('fx-surface');
        const s = h('span', 'fx-sheen');
        s.setAttribute('aria-hidden', 'true');
        s.style.setProperty('--sheen-angle', `${p.angle}deg`);
        el.append(s);
        const cleanup = [() => { s.remove(); el.classList.remove('fx-surface'); }];
        if (ctx.reduced) {
          s.classList.add('is-static'); // static highlight, no motion
        } else if (p.trigger === 'hover') {
          const on = () => s.animate(
            [{ transform: 'translate3d(-130%,0,0)' }, { transform: 'translate3d(130%,0,0)' }],
            { duration: ctx.ms(900), easing: EASE.inOut },
          );
          el.addEventListener('pointerenter', on);
          cleanup.push(() => el.removeEventListener('pointerenter', on));
        } else {
          const a = s.animate([
            { transform: 'translate3d(-130%,0,0)', offset: 0 },
            { transform: 'translate3d(130%,0,0)', offset: 0.35 },
            { transform: 'translate3d(130%,0,0)', offset: 1 },
          ], { duration: ctx.ms(p.period), iterations: Infinity, easing: 'cubic-bezier(.4,0,.2,1)' });
          cleanup.push(() => a.cancel());
        }
        return () => cleanup.forEach((f) => f());
      },
    },

    {
      id: 'surface.glass', name: 'Glass shimmer', category: 'surface', kind: 'persistent',
      minIntensity: 0.25, reduced: 'static',
      params: {
        size: num('Glint size (px)', 340, 120, 600, 10),
        strength: num('Strength', 0.5, 0.1, 1, 0.05),
      },
      apply(el, p, ctx) {
        el.classList.add('fx-surface');
        const g = h('span', 'fx-glint');
        g.setAttribute('aria-hidden', 'true');
        g.style.width = g.style.height = `${p.size}px`;
        g.style.setProperty('--glint', p.strength * Math.min(1, ctx.intensity * 1.6));
        el.append(g);
        const off = () => { el.classList.remove('fx-surface'); g.remove(); };
        if (ctx.reduced) {
          g.style.transform = `translate3d(${-p.size * 0.3}px,${-p.size * 0.4}px,0)`;
          g.style.opacity = '0.6';
          return off;
        }
        const move = (e) => {
          const r = el.getBoundingClientRect();
          g.style.transform = `translate3d(${e.clientX - r.left - p.size / 2}px,${e.clientY - r.top - p.size / 2}px,0)`;
        };
        const enter = (e) => { move(e); g.style.opacity = '1'; };
        const leave = () => { g.style.opacity = '0'; };
        el.addEventListener('pointerenter', enter);
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerleave', leave);
        return () => {
          el.removeEventListener('pointerenter', enter);
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerleave', leave);
          off();
        };
      },
    },

    {
      id: 'surface.grain', name: 'Film grain', category: 'surface', kind: 'persistent',
      minIntensity: 0.1, reduced: 'static',
      params: {
        opacity: num('Opacity', 0.08, 0.02, 0.25, 0.01),
        flicker: { type: 'boolean', label: 'Animate', default: true },
      },
      apply(el, p, ctx) {
        const g = h('div', 'fx-grain');
        g.setAttribute('aria-hidden', 'true');
        g.style.opacity = String(p.opacity * Math.min(1.4, 0.4 + ctx.intensity));
        document.body.append(g);
        let a;
        if (p.flicker && !ctx.reduced) {
          const pts = ['0,0', '-4%,-8%', '-8%,4%', '6%,-10%', '-3%,12%', '9%,6%', '-10%,-3%', '4%,9%'];
          a = g.animate(pts.concat(pts[0]).map((t) => ({ transform: `translate3d(${t.split(',').join(',')},0)` })),
            { duration: 900, iterations: Infinity, easing: 'steps(1,end)' });
        }
        return () => { a?.cancel(); g.remove(); };
      },
    },
  ];
}
