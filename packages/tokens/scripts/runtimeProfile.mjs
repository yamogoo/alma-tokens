import * as sass from 'sass';
import { fileURLToPath } from 'node:url';
import { declarationBlock, references, scopeDeclarations, validateCssGraph } from '@alma-tokens/core-tokens/css-scopes';

const scss = fileURLToPath(new URL('../scss/', import.meta.url));

/** The authored profile contains token declarations only. Reject unexpected
 * structure instead of silently dropping a declaration or cascade rule. */
export function readProfile(css) {
  const blocks = new Map();
  let block, media;
  for (const raw of css.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('/*')) continue;
    if (line.startsWith('@media ')) {
      media = line.slice(0, -2);
    } else if (line.endsWith('{')) {
      const selector = line.slice(0, -2);
      const key = media ? `${media} ${selector}` : selector;
      if (blocks.has(key)) throw new Error(`Duplicate profile selector: ${key}`);
      block = new Map();
      blocks.set(key, block);
    } else if (line === '}') {
      if (block) block = undefined;
      else media = undefined;
    } else {
      const match = line.match(/^(--[\w-]+):\s*(.+);$/);
      if (!match || !block) throw new Error(`Unexpected runtime profile line: ${line}`);
      if (block.has(match[1])) throw new Error(`Duplicate token: ${match[1]}`);
      block.set(match[1], match[2]);
    }
  }
  return blocks;
}

export function buildProfile(prefix) {
  // A fixed marker separates the configurable prefix from semantic identifiers.
  const marker = 'alma';
  const compiled = sass.compileString(`@use "prefix" with ($prefix: "${marker}"); @use "runtime/vueProfile.source";`, { loadPaths: [scss], quietDeps: true });
  return scopeProfile(compiled.css, marker).replaceAll('--alma-', `--${prefix}-`);
}

// The standalone Vue profile has its own pinned palette calibration. Copy
// role expressions, never evaluated colors or links to another treatment.
function outlineDeclarations(base, appearances, prefix) {
  const alpha = `--${prefix}-opacity-surface-`
  const color = `--${prefix}-color-surface-`
  for (const id of [...base.keys()]) {
    if (!id.startsWith(alpha + 'solid-')) continue
    const suffix = id.slice(alpha.length + 'solid-'.length)
    const source = suffix === 'default-background' ? 'transparent-disabled-background' :
      suffix.endsWith('-background') ? 'transparent-' + suffix : 'solid-' + suffix
    const value = base.get(alpha + source)
    if (!value) throw Error('Missing outline opacity source ' + source)
    base.set(alpha + 'outline-' + suffix, value)
  }
  for (const scope of appearances) for (const [id, value] of [...scope]) {
    if (id.startsWith('--'+prefix+'-color-card-') && id.endsWith('-subtle-fg')) {
      const key=id.slice(0,-'subtle-fg'.length)+'outline-'
      scope.set(key+'fg',value)
      scope.set(key+'border',value)
      scope.set(key+'bg','oklch(from '+value+' l c h / var(--'+prefix+'-opacity-alpha-0))')
    }
    if (!id.startsWith(color) || !id.includes('-subtle-') || id.includes('-medium-')) continue
    const output = id.replace('-subtle-', '-outline-')
    const [,,,state,channel] = id.slice(color.length).split('-')
    const source = channel === 'border' ? scope.get(id.replace(/-border$/, '-fg')) : value
    if (source?.startsWith('var('+color)) {
      scope.set(output,source.replace('-subtle-','-outline-').replace(/-fg\)$/, '-'+channel+')'))
      continue
    }
    if (!source?.includes('-color-role-')) throw Error('Missing profile role ' + id)
    const part = {bg:'background',fg:'foreground',border:'border'}[channel]
    const binding = source.replace(/-opacity-surface-subtle-[\w-]+/, '-opacity-surface-outline-' + state + '-' + part)
    scope.set(output, binding)

  }
}

export function scopeProfile(css, prefix) {
  const blocks = readProfile(css);
  const base = blocks.get(':root');
  const light = blocks.get(':root, [data-theme=light]');
  const dark = blocks.get('[data-theme=dark]');
  const compact = blocks.get('[data-density=compact]');
  const comfortable = blocks.get('[data-density=comfortable]');
  const responsive = [...blocks].find(([selector]) => selector.startsWith('@media '));
  if (!base || !light || !dark || !compact || !comfortable || !responsive || blocks.size !== 6) {
    throw new Error('The Vue profile must define base, light/dark, compact/comfortable and responsive calibration.');
  }
  outlineDeclarations(base,[light,dark],prefix);
  const root = new Map([...base, ...light]);
  for (const name of root.keys()) if (name !== name.toLowerCase()) throw new Error(`Non-lowercase public name: ${name}`);
  const appearanceKeys = new Set([...light.keys(), ...dark.keys()]);
  const densityKeys = new Set([...compact.keys(), ...comfortable.keys()]);
  const geometryFoundations = [...base.keys()].filter(name => ['size','spacing','radius','strokewidth'].some(family => name.startsWith(`--${prefix}-sizing-${family}-`)));
  const densityBoundaries = new Set([...densityKeys, ...geometryFoundations]);
  const responsiveKeys = new Set(responsive[1].keys());
  const palette = [...base.keys()].filter(name => name.startsWith(`--${prefix}-color-palette-`) || name.startsWith(`--${prefix}-opacity-alpha-`));
  const appearanceBoundaries = new Set([...appearanceKeys, ...palette]);
  const scopes = [];
  for (const [mode, values] of [['light', light], ['dark', dark]]) {
    const declarations = scopeDeclarations(root, values, appearanceBoundaries);
    scopes.push([`[data-theme="${mode}"]`, declarations]);
  }
  const defaults = new Map([...densityKeys].map(name => {
    if (!root.has(name)) throw new Error(`Density token lacks a default value: ${name}`);
    return [name, root.get(name)];
  }));
  const densityScopes = [['default', defaults], ['compact', compact], ['comfortable', comfortable]];
  const themeAffected = new Set(scopes.flatMap(([, declarations]) => [...declarations.keys()]));
  for (const [mode, values] of densityScopes) {
    const declarations = scopeDeclarations(root, values, densityBoundaries);
    for (const [name, value] of declarations) {
      if (themeAffected.has(name) && references(value).some(ref => themeAffected.has(ref))) {
        throw new Error(`Theme and density both change ${name}; explicit cross-axis binding required.`);
      }
    }
    scopes.push([`[data-density="${mode}"]`, declarations]);
  }
  // A scope reset uses its parent's selected appearance and explicit density
  // governs calibration even when the viewport also changes.
  const breakpoint = root.get(`--${prefix}-sizing-breakpoint-md`);
  if (!/^\d+(?:\.\d+)?px$/.test(breakpoint)) throw new Error('Expected a pixel medium breakpoint.');
  const mobile = scopeDeclarations(root, responsive[1], responsiveKeys);
  for (const [theme, colors] of [['light', light], ['dark', dark]]) {
    for (const [density, geometry] of densityScopes) {
      validateCssGraph(new Map([...root, ...colors, ...geometry]));
      validateCssGraph(new Map([...root, ...colors, ...mobile, ...geometry]));
    }
  }
  const lightScope = scopes[0][1];
  const darkScope = scopes[1][1];
  // Identical expressions can share selectors while still being declared on
  // every nested theme boundary. Root inherits the same Light definitions.
  const shared = new Map([...lightScope].filter(([name, value]) => darkScope.get(name) === value));
  const lightOnly = new Map([...lightScope].filter(([name]) => !shared.has(name)));
  const darkOnly = new Map([...darkScope].filter(([name]) => !shared.has(name)));
  const densityDefault = scopes[2][1];
  const rootOnly = new Map([...root].filter(([name]) => !lightScope.has(name) && !densityDefault.has(name)));
  const output = [declarationBlock(':root', rootOnly),
    declarationBlock(':root, [data-theme="light"], [data-theme="dark"]', shared),
    declarationBlock(':root, [data-theme="light"]', lightOnly),
    declarationBlock('[data-theme="dark"]', darkOnly),
    declarationBlock(':root, [data-density="default"]', densityDefault),
    `@media (width < ${breakpoint}) {\n${declarationBlock(':root, [data-density="default"]', mobile).split('\n').map(line => '  ' + line).join('\n')}\n}`,
    ...scopes.slice(3).map(([selector, values]) => declarationBlock(selector, values))];
  return '/* Generated Alma runtime profile. Licensed under MIT. */\n' + output.join('\n\n') + '\n';
}
