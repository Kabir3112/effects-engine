// The Effects runtime. Owns config, resolves which effects are active
// (toggle, intensity, reduced motion), applies them to [data-fx] elements,
// and drives the one-shot kinds (loader, page transition).
import { normalizeConfig, mergeConfig, makeScale, PRESETS } from './config.js';
import { once } from './lib.js';

export class Engine {
  #cleanups = [];
  #inited = [];
  #listeners = {};
  #timer = 0;
  #loaderToken = 0;
  #loaderHandle = null;
  #navBusy = false;

  constructor(registry, config = {}, { root = document, loaderHost, transitionHost } = {}) {
    this.registry = registry;
    this.root = root;
    this.hosts = { loader: loaderHost, transition: transitionHost };
    this.config = normalizeConfig(config, registry);
    this.gate = Promise.resolve();
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.mq.addEventListener('change', () => { this.refresh(); this.#emit('change', 'system-media'); });
    this.#syncDom();
  }

  // ---- events -----------------------------------------------------------
  on(evt, cb) { (this.#listeners[evt] ??= new Set()).add(cb); return () => this.#listeners[evt].delete(cb); }
  #emit(evt, arg) { this.#listeners[evt]?.forEach((cb) => cb(arg)); }

  // ---- state ------------------------------------------------------------
  get reduced() {
    const m = this.config.reducedMotion;
    return m === 'on' || (m === 'system' && this.mq.matches);
  }

  /**
   * `quiet` marks a re-apply caused by a content edit rather than by a motion
   * setting: reveal effects leave anything already on screen where it is, so
   * typing in the panel does not make the page replay its entrance.
   */
  ctx(quiet = false) {
    const s = makeScale(this.config.intensity);
    return {
      engine: this, intensity: this.config.intensity, reduced: this.reduced, quiet,
      ms: s.ms, px: s.px, gate: () => this.gate,
    };
  }

  #syncDom() { document.documentElement.dataset.fxReduced = String(this.reduced); }

  /** Why is (or isn't) this effect running? { active, reason, mode? } */
  status(id) {
    const def = this.registry.get(id);
    const c = this.config;
    if (!def) return { active: false, reason: 'unknown' };
    if (!c.effects[id]?.enabled) return { active: false, reason: 'off' };
    if (c.intensity <= 0 || c.intensity < def.minIntensity) return { active: false, reason: 'intensity' };
    if (this.reduced) {
      return def.reduced === 'static' ? { active: true, reason: 'static', mode: 'static' } : { active: false, reason: 'reduced' };
    }
    return { active: true, reason: 'ok' };
  }

  /** Active loader / transition: the enabled one of that kind, if it can run. */
  resolveOneShot(kind) {
    const def = this.registry.byKind(kind).find((d) => this.config.effects[d.id]?.enabled);
    if (!def) return null;
    return this.status(def.id).active ? def : null;
  }

  params(id, el) {
    const def = this.registry.get(id);
    const base = Object.fromEntries(Object.entries(def.params ?? {}).map(([k, v]) => [k, v.default]));
    let local = {};
    if (el?.dataset.fxParams) { try { local = JSON.parse(el.dataset.fxParams)[id] ?? {}; } catch { /* ignore */ } }
    return { ...base, ...this.config.effects[id]?.params, ...local };
  }

  // ---- config mutations (all funnel through setConfig) -------------------
  setConfig(patch, reason = 'config') {
    this.config = normalizeConfig(mergeConfig(this.config, patch), this.registry);
    this.#syncDom();
    this.#schedule();
    this.#emit('change', reason);
  }

  setPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    const effects = {};
    for (const def of this.registry.all()) effects[def.id] = { enabled: p.enable.includes(def.id) };
    this.setConfig({ preset: name, intensity: p.intensity, effects }, 'preset');
  }
  setIntensity(v) { this.setConfig({ preset: 'custom', intensity: v }, 'intensity'); }
  setReducedMotion(mode) { this.setConfig({ reducedMotion: mode }, 'reduced'); }
  setLoaderSkip(on) { this.setConfig({ loaderSkip: !!on }, 'loader-skip'); }
  /** Param overrides for one effect, e.g. the loader's pace and easing. */
  setParams(id, params) { this.setConfig({ effects: { [id]: { params } } }, 'params'); }
  setEnabled(id, on) {
    const def = this.registry.get(id);
    const effects = { [id]: { enabled: on } };
    // loaders / transitions are exclusive: one of each kind
    if (on && def.kind !== 'persistent') {
      for (const o of this.registry.byKind(def.kind)) if (o.id !== id) effects[o.id] = { enabled: false };
    }
    this.setConfig({ preset: 'custom', effects }, 'toggle');
  }

  #schedule() { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.refresh(), 120); }

  // ---- apply ------------------------------------------------------------
  #teardown() {
    this.#cleanups.reverse().forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    this.#cleanups = [];
    this.#inited.forEach((d) => { try { d.destroy?.(); } catch (e) { console.error(e); } });
    this.#inited = [];
  }

  /** (Re)apply all persistent effects to every [data-fx] element under root. */
  refresh({ quiet = false } = {}) {
    clearTimeout(this.#timer);
    this.#teardown();
    this.#syncDom();
    const ctx = this.ctx(quiet);
    for (const def of this.registry.byKind('persistent')) {
      if (this.status(def.id).active) { def.init?.(ctx); this.#inited.push(def); }
    }
    this.root.querySelectorAll('[data-fx]').forEach((el) => {
      for (const id of el.dataset.fx.split(/\s+/).filter(Boolean)) {
        const def = this.registry.get(id);
        if (!def || def.kind !== 'persistent' || !this.status(id).active) continue;
        try {
          const cleanup = def.apply(el, this.params(id, el), ctx);
          if (typeof cleanup === 'function') this.#cleanups.push(cleanup);
        } catch (e) { console.error(`[fx] ${id} failed`, e); }
      }
    });
    this.#emit('applied');
  }

  // ---- one-shots --------------------------------------------------------
  /** Reveal effects wait on this gate so they don't play under a loader/transition. */
  #hold() {
    let rel;
    this.gate = new Promise((r) => { rel = r; });
    return once(rel);
  }

  /** Initial mount: apply effects, then play the loader (if any). */
  mount() { return this.intro(); }

  /** Re-hide content, replay loader, reveal everything again. */
  async intro() {
    window.scrollTo(0, 0);
    const release = this.#hold();
    this.refresh();
    return this.#runLoader(release);
  }

  async #runLoader(release) {
    const host = this.hosts.loader;
    const token = ++this.#loaderToken;
    this.#loaderHandle?.cancel();
    this.#loaderHandle = null;
    const def = this.resolveOneShot('loader');
    if (!def || !host) {
      if (host) { host.hidden = true; host.replaceChildren(); }
      document.documentElement.classList.remove('fx-locked');
      release();
      return false;
    }
    host.className = 'fx-loader';
    host.replaceChildren();
    host.hidden = false;
    document.documentElement.classList.add('fx-locked');
    const handle = def.apply(host, this.params(def.id), { ...this.ctx(), release });
    this.#loaderHandle = handle;
    // Skip: cancelling the run resolves its chain, so the normal teardown below
    // still runs and the page is left exactly as a finished loader leaves it.
    const stopSkip = this.config.loaderSkip ? this.#offerSkip(host, handle) : null;
    await handle.done;
    stopSkip?.();
    release();
    if (token !== this.#loaderToken) return true; // superseded by a newer run
    host.getAnimations().forEach((a) => a.cancel()); // fill:both would otherwise keep the host invisible next run
    host.hidden = true;
    host.replaceChildren();
    document.documentElement.classList.remove('fx-locked');
    return true;
  }

  /** A real button plus Escape, added on top of whatever the loader built. */
  #offerSkip(host, handle) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fx-skip';
    btn.textContent = 'Skip intro';
    const skip = () => handle.cancel();
    const onKey = (e) => { if (e.key === 'Escape') skip(); };
    btn.addEventListener('click', skip);
    document.addEventListener('keydown', onKey);
    host.append(btn);
    return () => document.removeEventListener('keydown', onKey);
  }

  /** Page transition: cover -> swap() -> uncover. `swap` mutates the DOM. */
  async navigate(swap, { origin } = {}) {
    if (this.#navBusy) return;
    const def = this.resolveOneShot('transition');
    const finish = async () => { await swap(); window.scrollTo(0, 0); this.refresh(); };
    if (!def || !this.hosts.transition) return finish();
    this.#navBusy = true;
    const release = this.#hold();
    try {
      const handle = def.apply(this.hosts.transition, this.params(def.id), { ...this.ctx(), origin, release });
      await handle.run(finish, release);
    } finally {
      release();
      this.#navBusy = false;
    }
  }

  destroy() { this.#teardown(); this.#loaderHandle?.cancel(); }
}
