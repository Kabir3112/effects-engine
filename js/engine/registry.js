// Effect registry. Holds effect definitions with a uniform interface:
//
//   {
//     id: 'scroll.reveal',            // unique, dotted "<category>.<name>"
//     name: 'Fade reveal',
//     category: 'scroll' | 'loader' | 'transition' | 'hover' | 'surface',
//     kind: 'persistent' | 'loader' | 'transition',
//     minIntensity: 0..1,             // below this global intensity the effect is inactive
//     reduced: 'skip' | 'static',     // behaviour under reduced motion
//     params: { key: { type, label, default, min, max, step, options } },  // JSON-schema-lite
//     init(ctx)?, apply(el, params, ctx) -> cleanup | handle, destroy()?
//   }
//
// persistent: apply(el, params, ctx) returns a cleanup function.
// loader:     apply(host, params, ctx) returns { done: Promise, cancel() }.
// transition: apply(host, params, ctx) returns { run(swap, release): Promise, cancel() }.

const KINDS = ['persistent', 'loader', 'transition'];

export class Registry {
  #map = new Map();

  register(def) {
    const bad = (m) => { throw new Error(`Effect "${def?.id}": ${m}`); };
    if (!def || !def.id) bad('missing id');
    if (this.#map.has(def.id)) bad('duplicate id');
    if (!KINDS.includes(def.kind)) bad(`kind must be one of ${KINDS}`);
    if (typeof def.apply !== 'function') bad('missing apply()');
    this.#map.set(def.id, { minIntensity: 0, reduced: 'skip', params: {}, ...def });
    return this;
  }

  get(id) { return this.#map.get(id); }
  all() { return [...this.#map.values()]; }
  byKind(kind) { return this.all().filter((d) => d.kind === kind); }
}
