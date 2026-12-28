// Public entry: createEngine() registers the built-in library and returns an Engine.
import { Registry } from './registry.js';
import { Engine } from './engine.js';
import loaders from './effects/loaders.js';
import transitions from './effects/transitions.js';
import scroll from './effects/scroll.js';
import hover from './effects/hover.js';
import surfaces from './effects/surfaces.js';

export { PRESETS } from './config.js';

function createRegistry() {
  const reg = new Registry();
  // Factories keep per-engine state in closures, so several engines can coexist.
  [scroll, hover, surfaces, loaders, transitions].forEach((make) => make().forEach((d) => reg.register(d)));
  return reg;
}

export function createEngine(config, hosts) {
  return new Engine(createRegistry(), config, hosts);
}
