import {gradientsOf,editableGradients} from './gradientRegistry'
import { channelDefaults, roleProblem } from './appearanceChannels';
import { libraryId } from './backgroundLayers';
import { extendedRoleTokenPath, type ColorRoleToken, type ExtendedSemanticRole, type ExtensionGroup, type ThemeBuilderConfig } from './domain';
import { makeLayer } from './gradientSurface';
import { metaColorPath, metaColors, saveKeyColors, validMetaName } from './metaColors';
import { createEffect, effectRoot, metaEffects, saveEffect, type EffectType } from './metaEffects';
import { validateThemeColors } from './scopeColors';

export const tokenKinds = ['color', 'semantic', 'effect', 'gradient'] as const;
export type ThemeTokenKind = typeof tokenKinds[number];
export interface TokenDraft { kind: ThemeTokenKind; name: string; effect: EffectType }

export function groupContains(group: ExtensionGroup | undefined, kind: ThemeTokenKind, id: string) {
  return !group || group.tokens.includes(kind + ':' + id);
}

export function unlinkToken(config: ThemeBuilderConfig, kind: ThemeTokenKind, id: string) {
  for (const section of config.themes.extended.organization?.sections ?? []) {
    for (const group of section.groups) group.tokens = group.tokens.filter(key => key !== kind + ':' + id);
  }
}

export function tokenInventory(config: ThemeBuilderConfig) {
  return [
    ...metaColors(config).map(item => ({ key: 'color:' + item.name, label: item.label || item.name })),
    ...config.themes.extended.roles.map(item => ({ key: 'semantic:' + item.id, label: item.label })),
    ...Object.entries(metaEffects(config)).map(([id,item]) => ({ key: 'effect:' + id, label: item.label })),
    ...Object.entries(gradientsOf(config.themes) ?? {}).map(([id,item]) => ({ key: 'gradient:' + id, label: item.name })),
  ];
}

export function newRole(path: string, label: string): ExtendedSemanticRole {
  return { id: 'role-' + crypto.randomUUID(), path, label, channels: ['background'], interactive: false,
    statePattern: 'alma-default', values: { background: { ...channelDefaults.background } } };
}

export function accentTone(colors: readonly ColorRoleToken[], step: number) {
  return colors.find(item => item.name === 'accent/' + step)?.name ??
    colors.find(item => item.step === step)?.name ?? colors[0]?.name;
}

const slug = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '-');

export function draftProblem(config: ThemeBuilderConfig, draft: TokenDraft) {
  const key = slug(draft.name);
  if (draft.kind === 'gradient') {
    return draft.name.split(/[/.]/).some(part => ['__proto__','constructor','prototype'].includes(part.trim().toLowerCase()))
      ? 'Choose a different gradient name.' : '';
  }
  if (draft.kind === 'semantic') return '';
  if (!key) return 'Enter a name.';
  if (!validMetaName(key) || key in Object.prototype || key === 'prototype')
    return 'Start with a letter and use letters, digits or hyphens.';
  const exists = draft.kind === 'color' ? config.themes.default?.meta?.color?.[key] : metaEffects(config)[draft.effect + '/' + key];
  return exists ? 'That name is already in use.' : '';
}

// Prepare and validate before entering the store's single undo transaction.
export function prepareToken(config: ThemeBuilderConfig, draft: TokenDraft, colors: readonly ColorRoleToken[],
  palette: readonly {name:string}[]) {
  const problem = draftProblem(config, draft);
  if (problem) throw Error(problem);
  const label = draft.name.trim(), key = slug(label);
  const { kind, effect } = draft;
  const result = (id: string, path: string, write: () => void) => ({
    path, commit(group?: ExtensionGroup) {
      write();
      group?.tokens.push(kind + ':' + id);
    },
  });
  if (kind === 'semantic') {
    const roles = config.themes.extended.roles;
    const base = libraryId(label, 'custom-role', {});
    const role = newRole(base, label);
    let index = 1;
    if (base === 'surface') role.path = 'surface-role';
    const stem = role.path;
    while (!role.label || roles.some(other => other.path === role.path) || roleProblem(roles, role)) {
      role.path = stem + '-' + index;
      role.label = label || 'Custom role ' + index;
      index++;
    }
    return result(role.id, extendedRoleTokenPath(role,'background'), () => roles.unshift(role));
  }
  if (!colors.length && !(kind === 'effect' && effect === 'blur')) throw Error('Assign color roles first.');
  if (kind === 'gradient') {
    const id = libraryId(label, 'gradient', gradientsOf(config.themes) ?? {});
    const name = label || id.replace('gradient','Gradient').replace('-', ' ');
    const layer = makeLayer([accentTone(colors,400), accentTone(colors,800)],135);
    return result(id, 'gradients/' + id, () => { editableGradients(config.themes)[id] = {name, layers:[layer]}; });
  }
  if (kind === 'effect') {
    const id = effect + '/' + key;
    const desired = effect === 'glow' ? 'accent/500' : 'neutral/900';
    const color = colors.find(item => item.name === desired)?.name ?? colors[0]?.name;
    return result(id, effectRoot + id, () => saveEffect(config,id,createEffect(effect,label,color)));
  }
  const tone = colors.find(item => item.name === key + '/500')?.name ??
    colors.find(item => item.name.endsWith('/500'))?.name ?? colors[0].name;
  const rows = [...metaColors(config), {name:key, label, light:tone, dark:tone}];
  const copy = JSON.parse(JSON.stringify(config)) as ThemeBuilderConfig;
  saveKeyColors(copy, rows);
  validateThemeColors(copy, colors, palette);
  return result(key, metaColorPath(key), () => saveKeyColors(config,rows));
}
