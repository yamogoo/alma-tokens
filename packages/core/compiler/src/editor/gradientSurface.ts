import { defaultMotion, gradientLayers, type GradientLayer, type ThemeGradient } from '@alma-tokens/tokens/backgrounds';
import { generateColorRoles, type ColorRoleToken, type ThemeBuilderConfig } from './domain';
import { hexToRgb, rgbToOklch } from './engines';

export function makeLayer(colors: string[], angle = 90, type: GradientLayer['type'] = 'linear'): GradientLayer {
  return {
    type, angle, x: 50, y: 50,
    stops: colors.map((color, index) => ({ color, position: 100 * index / (colors.length - 1), opacity: 100 })),
  };
}

export const gradientPresets = [
  { name: 'Meadow', layer: makeLayer(['info/400', 'success/400', 'accent/400']) },
  { name: 'Ember', layer: makeLayer(['danger/500', 'warning/400'], 135) },
  { name: 'Orbit', layer: makeLayer(['accent/200', 'info/500'], 0, 'radial') },
];

export function meadow(): ThemeGradient {
  return {
    name: 'Meadow', layers: [structuredClone(gradientPresets[0].layer)],
    motion: { ...defaultMotion(), x: 15 },
    states: {
      hover: { motion: { ...defaultMotion(), x: 85, duration: 400 } },
      pressed: { motion: { ...defaultMotion(), x: 100, duration: 120 } },
    },
  };
}

function coordinates(hex: string) {
  const { l, c, h } = rgbToOklch(hexToRgb(hex));
  return [l, c * Math.cos(h), c * Math.sin(h)];
}

function closestRole(hex: string, roles: ColorRoleToken[]) {
  const point = coordinates(hex);
  let best = Infinity, name = '';
  for (const role of roles) {
    const distance = Math.hypot(...coordinates(role.hex).map((channel, i) => channel - point[i]));
    if (distance < best) { best = distance; name = role.name; }
  }
  if (!name) throw Error('Cannot convert gradient stops without color roles.');
  return name;
}

/** Preserve IDs and layer geometry when opening literal-color documents. */
export function restoreGradientSurfaces(config: ThemeBuilderConfig, gradients: ThemeBuilderConfig['themes']['gradients']) {
  const roles = generateColorRoles(config.colors);
  const names = new Set(roles.map(role => role.name));
  const preset = meadow();
  config.themes.gradients = gradients ?? (preset.layers[0].stops.every(stop => names.has(stop.color)) ? { meadow: preset } : {});
  for (const surface of Object.values(config.themes.gradients)) {
    for (const layer of gradientLayers(surface)) for (const stop of layer.stops) {
      if (/^#[\da-f]{6}$/i.test(stop.color)) stop.color = closestRole(stop.color, roles);
      if (!names.has(stop.color)) throw Error('Unknown role for gradient color stop ' + stop.color);
    }
  }
}
