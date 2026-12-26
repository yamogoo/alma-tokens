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
  compoundVariants: Array<{ when: Selection; set: SlotStyles; locked?: true }>;
}

/** Optional visual-only patches use the recipe's conditional mapping grammar. */
export interface RecipeOverrides {
  version: 1;
  appearances: Record<string, Record<string, RecipeStyles['compoundVariants']>>;
}

// The standalone web profile and the headless recipe share this declaration.
// The compiler projects the historical surface identity into the selected revision.
export function selectTrigger() {
  const typography = (field:string) => ({token:'typography/label-md',field})
  return {
    base: {
      display:'flex',width:'100%',alignItems:'center',justifyContent:'space-between',cursor:'pointer',
      borderWidth:0,whiteSpace:'nowrap',
      background:{token:'theme/default/models/surface/intent/neutral/treatment/solid/prominence/low/state/default/background'},
      color:{token:'theme/default/archetypes/text/primary/foreground'},
      fontFamily:typography('fontFamily'),fontWeight:typography('fontWeight'),fontSize:typography('fontSize'),
      lineHeight:typography('lineHeight'),letterSpacing:typography('letterSpacing'),
    },
    md: {
      height:{token:'component/default/archetypes/control/size/md/height'},
      paddingBlock:{token:'spacing/6'}, paddingInline:{token:'spacing/6'},
      gap:{token:'spacing/5'},borderRadius:{token:'radius/2'},
    },
  }
}

export const paddingEdges = {
  paddingInline: ['paddingInlineStart','paddingInlineEnd'],
  paddingBlock: ['paddingBlockStart','paddingBlockEnd'],
} as const

/** Expand legacy declarations within their own rule, before the selector cascade. */
export function logicalPadding(properties: Record<string,StyleValue>): Record<string,StyleValue> {
  const {padding, paddingInline, paddingBlock, ...sides} = properties
  for (const axis of ['paddingInline','paddingBlock'] as const) {
    const value = properties[axis] ?? padding
    if (value === undefined) continue
    for (const edge of paddingEdges[axis]) {
      if (!Object.hasOwn(sides,edge)) sides[edge] = value
    }
  }
  return sides
}

/** Reference cascade for consumers. Keep token evaluation separate from variant selection. */
export function selectRecipeStyles(styles: RecipeStyles, selection: Selection = {}, active: string[] = [], trace?: (slot:string, property:string, when:Selection, source:SlotStyles)=>void): SlotStyles {
  const axes = { ...styles.defaults, ...selection };
  if (styles.variants.presentation?.primary && styles.variants.presentation?.plain && styles.variants.intent) {
    const local = inputSelection(axes.intent, selection.presentation, Object.keys(styles.variants.intent))
    delete axes.intent
    Object.assign(axes, local)
  }
  const result: SlotStyles = {};
  function apply(slots: SlotStyles|undefined, when:Selection) {
    if(!slots)return
    for (const [slot, declarations] of Object.entries(slots)) {
      Object.assign(result[slot] ??= {}, declarations);
      if(trace)for(const property of Object.keys(declarations))trace(slot,property,when,slots)
    }
  }
  apply(styles.base,{});
  apply(styles.size[axes.size],{size:axes.size});
  for (const [axis, choices] of Object.entries(styles.variants)) apply(choices[axes[axis]],{[axis]:axes[axis]});
  const states = new Set([axes.state, ...active]);
  for (const state of styles.statePriority) {
    if (!states.has(state)) continue;
    axes.state = state;
    apply(styles.states[state],{state});
  }
  for (const rule of styles.compoundVariants)
    if (Object.entries(rule.when).every(([axis, choice]) => axes[axis] === choice)) apply(rule.set,rule.when);
  return result;
}

/** Project each declaration atomically. Dropping an operand must drop the entire calculation. */
export function projectStyles(
  styles: RecipeStyles,
  reference: (ref: StyleReference, slot: string) => StyleReference | undefined,
  allowed: (axis: string, choice: string) => boolean = () => true,
  declarations: (properties: Record<string,StyleValue>) => Record<string,StyleValue> = properties => properties,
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
      for (const [key, value] of Object.entries(declarations(properties))) {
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
    compoundVariants: styles.compoundVariants.flatMap(({ when, set, locked }) => {
      if (!Object.entries(when).every(([axis, value]) => allowed(axis, value))) return [];
      const mapped = slots(set);
      return Object.keys(mapped).length ? [{ when, set: mapped, ...(locked ? {locked} : {}) }] : [];
    }),
    ...(partial ? { partial } : {}),
  };
}
