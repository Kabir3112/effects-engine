// Small shared helpers for the MYINTRODUCTION Effects engine (no dependencies).

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export const EASE = {
  out: 'cubic-bezier(.16,1,.3,1)',
  inOut: 'cubic-bezier(.76,0,.24,1)',
  spring: 'cubic-bezier(.34,1.56,.64,1)',
};

export function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * A cancellable animation "run". Wraps WAAPI so effects can sequence steps with
 * async/await and tear everything down with one cancel().
 *  play(el, keyframes, opts) -> Promise (resolves on finish OR cancel, never rejects)
 *  opts.release: cancel the animation after it ends (so it stops overriding CSS)
 */
export function createRun() {
  const anims = new Set();
  const waiters = new Set();
  let dead = false;
  return {
    get dead() { return dead; },
    play(el, keyframes, { release = false, ...opts } = {}) {
      if (dead) return Promise.resolve();
      const a = el.animate(keyframes, { fill: 'both', ...opts });
      anims.add(a);
      return a.finished.then(
        () => { if (release) { a.cancel(); anims.delete(a); } },
        () => {},
      );
    },
    wait(ms) {
      if (dead) return Promise.resolve();
      return new Promise((res) => {
        const t = setTimeout(() => { waiters.delete(done); res(); }, ms);
        const done = () => { clearTimeout(t); res(); };
        waiters.add(done);
      });
    },
    cancel() {
      dead = true;
      anims.forEach((a) => a.cancel());
      anims.clear();
      waiters.forEach((w) => w());
      waiters.clear();
    },
  };
}

/** Calls cb once when `el` first enters the viewport. Returns a disconnect fn. */
export function onceVisible(el, cb, rootMargin = '0px 0px -8% 0px') {
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); cb(); }
  }, { threshold: 0, rootMargin });
  io.observe(el);
  return () => io.disconnect();
}

export const once = (fn) => { let called = false; return (...a) => { if (!called) { called = true; return fn(...a); } }; };
