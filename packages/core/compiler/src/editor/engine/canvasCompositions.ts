import type { Registry } from '../dtcg/types';
import { cssName } from '../dtcg/css';
import { publicName } from '../dtcg/naming';
import { dsPrefix } from '@alma-tokens/tokens/prefix';

export interface CompositionSample {
  owner: string;
  tokens: Record<string, string>;
}

export function canvasCompositions(registry: Registry, owners: readonly string[]): CompositionSample[] {
  const compositions = new Map<string, CompositionSample>(owners.map(owner => [owner, { owner, tokens: {} }]));
  const prefix = 'theme/default/composed/';
  for (const { metadata } of registry.tokens) {
    if (!metadata.sourcePath.startsWith(prefix)) continue;
    const [owner, ...slot] = metadata.sourcePath.slice(prefix.length).split('/');
    if (!compositions.has(owner)) continue;
    compositions.get(owner)!.tokens[slot.join('/')] = cssName(publicName(metadata, { prefix: dsPrefix }));
  }
  return Array.from(compositions.values());
}
