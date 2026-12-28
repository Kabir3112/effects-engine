// Effects config: plain JSON, safe to store in the database and edit in the builder.
//
// {
//   "version": 1,
//   "preset": "still" | "soft" | "cinematic" | "custom",
//   "intensity": 0..1,                       // 0 = everything off
//   "reducedMotion": "system" | "on" | "off",// on/off = simulate (editor preview)
//   "loaderSkip": bool,                      // offer the visitor a way past the loader
//   "effects": { "<id>": { "enabled": bool, "params": { ...overrides } } }
// }

export const PRESETS = {
  still: {
    label: 'Still',
    intensity: 0.15,
    enable: ['scroll.reveal', 'transition.fade'],
  },
  soft: {
    label: 'Soft',
    intensity: 0.5,
    enable: [
      'scroll.reveal', 'scroll.split', 'surface.sheen', 'surface.glass', 'surface.grain',
      'loader.curtain', 'transition.fade',
    ],
  },
  cinematic: {
    label: 'Cinematic',
    intensity: 0.9,
    enable: [
      'scroll.reveal', 'scroll.split', 'scroll.parallax', 'hover.magnetic', 'hover.cursor',
      'surface.sheen', 'surface.glass', 'surface.grain', 'loader.letters', 'transition.wipe',
    ],
  },
};

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(+v) ? +v : 0));

/** Fill every registered effect, clamp values, drop unknown keys. */
export function normalizeConfig(input = {}, registry) {
  const presetName = PRESETS[input.preset] ? input.preset : (input.preset === 'custom' ? 'custom' : 'soft');
  const preset = PRESETS[presetName] ?? PRESETS.soft;
  const effects = {};
  for (const def of registry.all()) {
    const given = input.effects?.[def.id] ?? {};
    effects[def.id] = {
      enabled: typeof given.enabled === 'boolean' ? given.enabled : preset.enable.includes(def.id),
      params: { ...(given.params ?? {}) },
    };
  }
  return {
    version: 1,
    preset: presetName,
    intensity: clamp01(input.intensity ?? preset.intensity),
    reducedMotion: ['system', 'on', 'off'].includes(input.reducedMotion) ? input.reducedMotion : 'system',
    loaderSkip: input.loaderSkip !== false,
    effects,
  };
}

/** Shallow top-level merge, per-effect merge for `effects`. */
export function mergeConfig(base, patch = {}) {
  const out = { ...base, ...patch, effects: { ...base.effects } };
  for (const [id, v] of Object.entries(patch.effects ?? {})) {
    out.effects[id] = { ...base.effects[id], ...v, params: { ...base.effects[id]?.params, ...v.params } };
  }
  return out;
}

/**
 * Global intensity -> scale factors. This is the single place the slider is
 * translated into durations and distances.
 *   ms(v): durations stretch slightly with intensity (0.7x .. 1.3x)
 *   px(v): distances scale hard (0 .. 2x, 1x at intensity 0.5)
 */
export function makeScale(intensity) {
  const d = 0.7 + 0.6 * intensity;
  const p = Math.min(2, intensity * 2);
  return { ms: (v) => Math.round(v * d), px: (v) => v * p };
}
