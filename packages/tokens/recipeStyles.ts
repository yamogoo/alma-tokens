import { inputSelection } from './recipeFacets.ts'

/** Portable values. Typography fields address rows in the graph and individual tokens in DTCG. */
export interface StyleReference { token: string; field?: string }
export type StyleValue = string | number | StyleReference | { input: string } |
  { op: 'add' | 'subtract' | 'multiply' | 'divide' | 'max' | 'min' | 'linearGradient'; args: StyleValue[] };
export type SlotStyles = Record<string, Record<string, StyleValue>>;
export type Selection = Record<string, string>;
export interface RecipeStyles {
  /** Set when the selected registry or enabled roles omit a declaration or choice. */
  partial?: true;
  defaults: Selection;
  base: SlotStyles;
  size: Record<string, SlotStyles>;
  variants: Record<string, Record<string, SlotStyles>>;
  states: Record<string, SlotStyles>;
  /** Lowest first. Multiple active states may contribute independent properties. */
  statePriority: string[];
  compoundVariants: Array<{ when: Selection; set: SlotStyles }>;
}

/** Optional visual-only patches use the recipe's conditional mapping grammar. */
export interface RecipeOverrides {
  version: 1;
  appearances: Record<string, Record<string, RecipeStyles['compoundVariants']>>;
}

/** Reference cascade for consumers. Keep token evaluation separate from variant selection. */
export function selectRecipeStyles(styles: RecipeStyles, selection: Selection = {}, active: string[] = []): SlotStyles {
  const axes = { ...styles.defaults, ...selection };
  if (styles.variants.presentation?.primary && styles.variants.presentation?.plain && styles.variants.intent) {
    const local = inputSelection(axes.intent, selection.presentation, Object.keys(styles.variants.intent))
    delete axes.intent
    Object.assign(axes, local)
  }
  const result: SlotStyles = {};
  function apply(slots?: SlotStyles) {
    for (const [slot, declarations] of Object.entries(slots ?? {}))
      Object.assign(result[slot] ??= {}, declarations);
  }
  apply(styles.base);
  apply(styles.size[axes.size]);
  for (const [axis, choices] of Object.entries(styles.variants)) apply(choices[axes[axis]]);
  const states = new Set([axes.state, ...active]);
  for (const state of styles.statePriority) {
    if (!states.has(state)) continue;
    axes.state = state;
    apply(styles.states[state]);
  }
  for (const rule of styles.compoundVariants)
    if (Object.entries(rule.when).every(([axis, choice]) => axes[axis] === choice)) apply(rule.set);
  return result;
}

/** Project each declaration atomically. Dropping an operand must drop the entire calculation. */
export function projectStyles(
  styles: RecipeStyles,
  reference: (ref: StyleReference, slot: string) => StyleReference | undefined,
  allowed: (axis: string, choice: string) => boolean = () => true,
): RecipeStyles {
  let partial = styles.partial;
  function project(value: StyleValue, slot: string): StyleValue | undefined {
    if (typeof value !== 'object' || 'input' in value) return value;
    if ('token' in value) return reference(value, slot);
    const args: StyleValue[] = [];
    for (const arg of value.args) {
      const mapped = project(arg, slot);
      if (mapped === undefined) return;
      args.push(mapped);
    }
    return { op: value.op, args };
  }
  function slots(source: SlotStyles): SlotStyles {
    const result: SlotStyles = {};
    for (const [slot, properties] of Object.entries(source)) {
      const mapped: SlotStyles[string] = {};
      for (const [key, value] of Object.entries(properties)) {
        const next = project(value, slot);
        if (next !== undefined) mapped[key] = next;
        else partial = true;
      }
      if (Object.keys(mapped).length) result[slot] = mapped;
    }
    return result;
  }
  function choices(axis: string, values: Record<string, SlotStyles>) {
    const result: Record<string, SlotStyles> = {};
    for (const [key, value] of Object.entries(values)) {
      if (allowed(axis, key)) result[key] = slots(value);
      else partial = true;
    }
    return result;
  }
  const variants = Object.fromEntries(Object.entries(styles.variants).map(([axis, values]) => [axis, choices(axis, values)]));
  const size = choices('size', styles.size);
  const states = choices('state', styles.states);
  const defaults = { ...styles.defaults };
  for (const [axis, value] of Object.entries(defaults)) {
    if (allowed(axis, value)) continue;
    const next = Object.keys(axis === 'size' ? size : axis === 'state' ? states : variants[axis] ?? {})[0];
    if (next) defaults[axis] = next;
    else delete defaults[axis];
  }
  return {
    defaults, base: slots(styles.base), size, variants, states,
    statePriority: styles.statePriority.filter(state => allowed('state', state)),
    compoundVariants: styles.compoundVariants.flatMap(({ when, set }) => {
      if (!Object.entries(when).every(([axis, value]) => allowed(axis, value))) return [];
      const mapped = slots(set);
      return Object.keys(mapped).length ? [{ when, set: mapped }] : [];
    }),
    ...(partial ? { partial } : {}),
  };
}
