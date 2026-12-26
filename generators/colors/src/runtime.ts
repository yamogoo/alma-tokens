import { generatedColorAtStep } from './engine.js';
import type {ColorScaleDistribution} from '../../types.js';
type ScaleProfile = typeof colorAlgorithms[number];

export const colorAlgorithms = ['oklch', 'hct', 'linear', 'perceptual', 'material'] as const;
export const colorEngineVersion = '1.0.0';
export interface ColorSeed {
  distribution?: ColorScaleDistribution;
  name: string;
  hex: string;
  algorithm: ScaleProfile;
  samples?: Record<number,string>;
}
export interface ColorStop {
  step: number;
  hex: string;
  sourceRef: string;
  alphaByte: number;
  variable: string;
  alphaVariable: string;
}
export interface ColorManifest {
  schemaVersion: 1;
  engineVersion: string;
  gamut: 'srgb';
  prefix: string;
  seeds: Record<string,ColorSeed>;
  roles: Record<string,{seedId: string; stops: ColorStop[]}>;
}
export interface ColorChange { hex: string; seedId?: string; algorithm?: ScaleProfile }
export type ColorPatch = Record<string, string | ColorChange | null>;
export interface ColorScale { solid: Record<number,string>; alpha: Record<number,string> }
export interface ColorTarget {
  style: {
    getPropertyValue(key: string): string;
    getPropertyPriority(key: string): string;
    setProperty(key: string, value: string, priority?: string): void;
    removeProperty(key: string): string;
  };
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
const validHex = (hex: string) => typeof hex === 'string' && /^#[\da-f]{6}$/i.test(hex);
const alphaHex = (hex: string, byte: number) => hex + byte.toString(16).padStart(2, '0').toUpperCase();
export function validateColorManifest(m: ColorManifest) {
  if (m.schemaVersion !== 1 || m.engineVersion !== colorEngineVersion || m.gamut !== 'srgb' || !/^[\w-]+$/.test(m.prefix))
    throw Error('Unsupported color manifest');
  const variables = new Set<string>();
  for (const seed of Object.values(m.seeds)) {
    if (seed.distribution) generatedColorAtStep({...seed,id:'seed',role:'seed'},seed.algorithm,500);
    if (!validHex(seed.hex) || !colorAlgorithms.includes(seed.algorithm) || !Object.values(seed.samples ?? {}).every(validHex))
      throw Error('Invalid color seed');
  }
  for (const [name, role] of Object.entries(m.roles)) {
    if (!Object.hasOwn(m.seeds,role.seedId) || !role.stops.length) throw Error('Invalid role ' + name);
    let previous = -1;
    for (const stop of role.stops) {
      if (!Number.isInteger(stop.step) || stop.step <= previous || stop.step > 1000 || !validHex(stop.hex) ||
        !Number.isInteger(stop.alphaByte) || stop.alphaByte < 0 || stop.alphaByte > 255) throw Error('Invalid color stop');
      previous = stop.step;
      for (const key of [stop.variable, stop.alphaVariable]) {
        if (!/^--[\w-]+$/.test(key) || !key.startsWith('--' + m.prefix + '-color-') || variables.has(key)) throw Error('Invalid color variable ' + key);
        variables.add(key);
      }
    }
  }
}

// DOM is optional. Each target owns only its inline delta and scope marker.
export function createColorRuntime(options: { manifest: ColorManifest; target?: ColorTarget }) {
  const manifest = structuredClone(options.manifest);
  validateColorManifest(manifest);
  const marker = 'data-' + manifest.prefix + '-colors';
  const cache = new Map<string,ColorScale>();
  const changes = new Map<string,ColorChange>();
  const listeners = new Set<(roles: readonly string[]) => void>();
  const targets = new Map<ColorTarget, { marked: boolean; original: Map<string,[string,string]> }>();
  let destroyed = false;
  function check() { if (destroyed) throw Error('Color runtime destroyed'); }
  function role(id: string) {
    check();
    if (!Object.hasOwn(manifest.roles,id)) throw Error('Unknown role ' + id);
    return manifest.roles[id]!;
  }
  function seed(id: string) {
    if (!Object.hasOwn(manifest.seeds,id)) throw Error('Unknown seed ' + id);
    return manifest.seeds[id]!;
  }
  function get(id: string) {
    const {seedId} = role(id);
    const value = changes.get(id) ?? { seedId, hex: seed(seedId).hex };
    return { ...value, algorithm: value.algorithm ?? seed(seedId).algorithm };
  }
  function scale(id: string, value?: ColorChange) {
    const {seedId, stops} = role(id);
    const key = JSON.stringify([id,value]);
    const hit = cache.get(key);
    if (hit) return hit;
    const result: ColorScale = { solid: {}, alpha: {} };
    const original = seed(seedId);
    const algorithm = value?.algorithm ?? original.algorithm;
    const hex = value?.hex ?? original.hex;
    const selected = value?.seedId ? seed(value.seedId) : undefined;
    const source = {id, name:id, role:id, hex, distribution:(selected ?? original).distribution};
    for (const stop of stops) {
      const sample = selected?.algorithm === algorithm ? selected.samples?.[stop.step] : undefined;
      result.solid[stop.step] = value ? sample ?? generatedColorAtStep(source,algorithm,stop.step) : stop.hex;
      result.alpha[stop.step] = alphaHex(hex,stop.alphaByte);
    }
    if (cache.size >= 64) cache.delete(cache.keys().next().value!);
    cache.set(key,result);
    return result;
  }
  function write(target: ColorTarget, patch: Map<string,string | undefined>) {
    const { original } = targets.get(target)!;
    const style = target.style;
    for (const [key,value] of patch) {
      if (value === undefined) {
        const saved = original.get(key);
        if (!saved) continue;
        if (saved[0]) style.setProperty(key,...saved);
        else style.removeProperty(key);
        original.delete(key);
      } else {
        if (!original.has(key)) original.set(key,[style.getPropertyValue(key),style.getPropertyPriority(key)]);
        style.setProperty(key,value);
      }
    }
  }
  function delta(id: string, next: ColorChange | undefined, prev: ColorChange | undefined, patch: Map<string,string | undefined>) {
    const before = prev && scale(id,prev);
    const after = next && scale(id,next);
    for (const {step, variable, alphaVariable} of role(id).stops) {
      if (before?.solid[step] !== after?.solid[step]) patch.set(variable,after?.solid[step]);
      if (before?.alpha[step] !== after?.alpha[step]) patch.set(alphaVariable,after?.alpha[step]);
    }
  }
  function attach(target: ColorTarget) {
    check();
    if (targets.has(target)) return;
    const patch = new Map<string,string | undefined>();
    changes.forEach((value,id) => delta(id,value,undefined,patch));
    targets.set(target,{marked:target.hasAttribute(marker),original:new Map()});
    if (!target.hasAttribute(marker)) target.setAttribute(marker,'');
    write(target,patch);
  }
  function detach(target: ColorTarget) {
    const record = targets.get(target);
    if (!record) return;
    write(target,new Map([...record.original.keys()].map(key => [key,undefined])));
    if (!record.marked) target.removeAttribute(marker);
    targets.delete(target);
  }
  function update(values: ColorPatch) {
    check();
    const batch = new Map<string,ColorChange | undefined>();
    const patch = new Map<string,string | undefined>();
    for (const [id,input] of Object.entries(values)) {
      role(id);
      const value = typeof input === 'string' ? {hex:input} : input;
      let next: ColorChange | undefined;
      if (value !== null) {
        if (!value || !validHex(value.hex) || value.algorithm !== undefined && !colorAlgorithms.includes(value.algorithm))
          throw Error('Invalid color or algorithm for ' + id);
        const hex = value.hex.toUpperCase();
        if (value.seedId !== undefined && seed(value.seedId).hex.toUpperCase() !== hex) throw Error('Seed mismatch');
        next = {hex, ...value.seedId && {seedId:value.seedId}, ...value.algorithm && {algorithm:value.algorithm}};
      }
      const prev = changes.get(id);
      if (JSON.stringify(prev) === JSON.stringify(next)) continue;
      delta(id,next,prev,patch);
      batch.set(id,next);
    }
    if (!batch.size) return;
    for (const target of targets.keys()) write(target,patch);
    batch.forEach((value,id) => value ? changes.set(id,value) : changes.delete(id));
    for (const listener of listeners) listener([...batch.keys()]);
  }
  if (options.target) attach(options.target);
  return {
    get, update, attach, detach,
    getScale: (id: string) => structuredClone(scale(id,changes.get(id))),
    getChanges: (): Record<string,ColorChange> => structuredClone(Object.fromEntries(changes)),
    set: (id: string, hex: string, options?: {algorithm?: ScaleProfile}) => update({[id]:{hex,algorithm:options?.algorithm}}),
    setRoleSeed: (id: string, seedId: string, options?: {algorithm?: ScaleProfile}) =>
      update({[id]:{seedId,hex:seed(seedId).hex,algorithm:options?.algorithm}}),
    reset: (id: string) => update({[id]:null}),
    resetAll: () => update(Object.fromEntries([...changes.keys()].map(id=>[id,null]))),
    subscribe(listener: (roles: readonly string[]) => void) {
      check();
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    destroy() {
      for (const target of targets.keys()) detach(target);
      cache.clear(); changes.clear(); listeners.clear(); destroyed = true;
    },
  };
}
export type ColorRuntime = ReturnType<typeof createColorRuntime>;
