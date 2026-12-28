import { h, finePointer, lerp, EASE } from '../lib.js';

const num = (label, def, min, max, step = 1) => ({ type: 'number', label, default: def, min, max, step });

export default function create() {
  return [
    {
      id: 'hover.magnetic', name: 'Magnetic button', category: 'hover', kind: 'persistent',
      minIntensity: 0.4, reduced: 'skip',
      params: {
        strength: num('Pull strength', 0.35, 0.05, 0.8, 0.05),
        reach: num('Reach (px)', 60, 0, 160, 5),
      },
      apply(el, p, ctx) {
        if (!finePointer()) return;
        const k = p.strength * Math.min(1.6, ctx.px(1));
        const move = (e) => {
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2);
          const dy = e.clientY - (r.top + r.height / 2);
          el.style.transition = 'transform .25s cubic-bezier(.2,.8,.2,1)';
          el.style.transform = `translate3d(${(dx * k).toFixed(1)}px,${(dy * k).toFixed(1)}px,0)`;
        };
        const leave = () => {
          el.style.transition = `transform ${ctx.ms(700)}ms ${EASE.spring}`;
          el.style.transform = '';
        };
        // listen on a padded zone so the pull starts before the pointer reaches the button
        const zone = h('span', 'fx-mag-zone');
        zone.style.inset = `-${p.reach}px`;
        el.append(zone);
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerleave', leave);
        return () => {
          zone.remove();
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerleave', leave);
          el.style.transition = ''; el.style.transform = '';
        };
      },
    },

    {
      id: 'hover.cursor', name: 'Custom cursor', category: 'hover', kind: 'persistent',
      minIntensity: 0.4, reduced: 'skip',
      params: {
        lag: num('Ring smoothing', 0.18, 0.05, 0.6, 0.01),
        hoverScale: num('Hover scale', 1.9, 1, 3, 0.1),
      },
      apply(body, p) {
        if (!finePointer()) return;
        const mk = (cls) => { const w = h('div', `fx-cursor ${cls}`); w.setAttribute('aria-hidden', 'true'); const i = h('i'); w.append(i); document.body.append(w); return w; };
        const dot = mk('fx-cursor-dot'); const ring = mk('fx-cursor-ring');
        const root = document.documentElement;
        root.classList.add('fx-cursor-on');
        let tx = -100, ty = -100, rx = -100, ry = -100, raf = 0, seen = false;
        const loop = () => {
          rx = lerp(rx, tx, p.lag); ry = lerp(ry, ty, p.lag);
          dot.style.transform = `translate3d(${tx}px,${ty}px,0)`;
          ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
          raf = requestAnimationFrame(loop);
        };
        const over = (e) => {
          const t = e.target;
          const off = t.closest?.('.panel');
          dot.classList.toggle('is-off', !!off); ring.classList.toggle('is-off', !!off);
          const act = !off && !!t.closest?.('a,button,[data-cursor]');
          ring.firstChild.style.transform = `scale(${act ? p.hoverScale : 1})`;
        };
        const move = (e) => {
          tx = e.clientX; ty = e.clientY;
          if (!seen) { seen = true; rx = tx; ry = ty; dot.classList.add('is-on'); ring.classList.add('is-on'); }
          over(e);
        };
        const out = () => { dot.classList.remove('is-on'); ring.classList.remove('is-on'); seen = false; };
        addEventListener('pointermove', move, { passive: true });
        document.documentElement.addEventListener('pointerleave', out);
        raf = requestAnimationFrame(loop);
        return () => {
          cancelAnimationFrame(raf);
          removeEventListener('pointermove', move);
          document.documentElement.removeEventListener('pointerleave', out);
          root.classList.remove('fx-cursor-on');
          dot.remove(); ring.remove();
        };
      },
    },
  ];
}
