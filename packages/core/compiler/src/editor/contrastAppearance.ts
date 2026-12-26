import {createContrastEvaluator, luminance, over, type ContrastGraph, type contrastRegistry, type RGBA} from './contrast';
import type {ThemeMode} from './domain';
import {appearancePath} from './tokenArchitecture';

export const CONTRAST_MINIMUM = 12;

function tint(color: RGBA, white: boolean, step: number): RGBA {
  const channel = (value: number) => Math.round(value * (255 - step) + (white ? step : 0)) / 255;
  return {r: channel(color.r), g: channel(color.g), b: channel(color.b), a: 1};
}

function hex(color: RGBA) {
  return '#' + [color.r, color.g, color.b].map(value => Math.round(value * 255).toString(16).padStart(2, '0')).join('');
}

/** Derive opaque colors from the actual composited appearance, including its authored overrides. */
export function contrastAppearance(graph: ContrastGraph, registry: ReturnType<typeof contrastRegistry>, mode: ThemeMode) {
  const source = createContrastEvaluator(graph, registry);
  const colors = new Map<string, RGBA>();
  const neighbors = new Map<string, Set<string>>();
  function connect(id: string, other: string, color: RGBA) {
    if (!colors.has(id)) colors.set(id, color);
    if (!neighbors.has(id)) neighbors.set(id, new Set());
    neighbors.get(id)!.add(other);
  }
  for (const pair of registry.pairs) {
    if (pair.inactive || pair.required === false) continue;
    const background = source.surface(pair.background, mode, pair.backdrop);
    const foreground = source.color(pair.foreground, mode);
    if (!foreground || !background) throw new Error(`Cannot resolve contrast pair ${pair.id} in ${mode}.`);
    connect(pair.background, pair.foreground, background);
    connect(pair.foreground, pair.background, over(foreground, background));
  }

  // Shared roles must stay on the same side of every pair. Choose the orientation
  // that best preserves the original light/dark ordering of each connected group.
  const white = new Map<string, boolean>();
  for (const start of neighbors.keys()) {
    if (white.has(start)) continue;
    white.set(start, mode === 'light');
    const group = new Set([start]);
    let score = 0;
    for (const id of group) {
      for (const other of neighbors.get(id)!) {
        if (white.get(other) === white.get(id)) throw new Error(`Conflicting contrast pairs for ${id} and ${other}.`);
        white.set(other, !white.get(id));
        group.add(other);
        score += (white.get(id) ? 1 : -1) * (luminance(colors.get(id)!) - luminance(colors.get(other)!));
      }
    }
    if (score < 0) for (const id of group) white.set(id, !white.get(id));
  }

  // Search in quantized sRGB. Moving a shared color further towards its endpoint
  // can only increase the contrast of the other pairs that depend on it.
  const steps = new Map<string, number>();
  for (const [light, others] of neighbors) {
    if (!white.get(light)) continue;
    for (const dark of others) {
      let low = 0, high = 255;
      while (low < high) {
        const middle = (low + high) >> 1;
        const a = luminance(tint(colors.get(light)!, true, middle));
        const b = luminance(tint(colors.get(dark)!, false, middle));
        if ((a + .05) / (b + .05) >= CONTRAST_MINIMUM) high = middle;
        else low = middle + 1;
      }
      for (const id of [light, dark]) steps.set(id, Math.max(steps.get(id) ?? 0, low));
    }
  }
  const targets = new Map([...steps].map(([id, step]) => [id, hex(tint(colors.get(id)!, white.get(id)!, step))]));
  const theme = graph.theme.map(token => {
    const id = appearancePath(token), target = targets.get(id);
    if (!target) return token;
    const ref = token[`${mode}ColorValue`]?.colorRef ?? token[mode];
    const original = source.color(id, mode)!;
    // Keep equivalent component aliases and already sufficient opaque palette values.
    if (original.a === 1 && (targets.get(ref) ?? hex(original)) === target) return token;
    return {...token, [mode]: target, [`${mode}ColorValue`]: {colorRef: target},
      [`${mode}OpacityRef`]: undefined, [`${mode}AlphaRef`]: undefined, [`${mode}Alpha`]: 1};
  });
  const checks = createContrastEvaluator({...graph, theme}, registry)().filter(check => check.mode === mode);
  const failed = checks.find(check => check.status !== 'exempt' && (check.ratio ?? 0) < CONTRAST_MINIMUM);
  if (failed) throw new Error(`Cannot reach ${CONTRAST_MINIMUM}:1 for ${failed.id} in ${mode}.`);
  return {theme, checks: checks.map(check => check.status === 'exempt' ? check : {...check, minimum: CONTRAST_MINIMUM})};
}
