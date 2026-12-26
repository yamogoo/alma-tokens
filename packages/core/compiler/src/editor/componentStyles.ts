import {surfaceTreatments,inputPresentations,buttonDefaults,inputDefaults,groupDefaults,iconDefaults,inputAxes,groupAxes,insets} from '@alma-tokens/tokens/recipe-facets';
import { CONTROL_SIZES, ICON_SIZES, PROMINENCES, SURFACE_INTENTS, SURFACE_MODEL_ROOT } from '../semanticPath';
import {internalSlot} from './controlSlots';
import {selectTrigger} from './recipeStyles';
import type { RecipeStyles, SlotStyles, StyleReference, StyleValue } from './recipeStyles';

const ref = (token: string): StyleReference => ({ token });
const geometry = (path: string) => ref('component/default/archetypes/' + path);
const color = (path: string) => ref('theme/default/archetypes/' + path);
const composed = (path: string) => ref('theme/default/composed/' + path);
const control = (size: string, key: string) => geometry('control/size/' + size + '/' + key);
const space = (step: number) => ref('spacing/' + step);
const radius = (step: number | 'full') => ref('radius/' + step);
const text = (role: string) => color('text/' + role + '/foreground');
const input = (name: string) => ({ input: name });
const calc = (op: Extract<StyleValue, { op: string }>['op'], ...args: StyleValue[]): StyleValue => ({ op, args });
const square = (size: StyleValue) => ({ width: size, height: size });
const inline = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center' };
const side = { ...inline, flex: 'none', gap: 'inherit' };
const stroke = geometry('separator/default/borderWidth');
const ring = {
  outlineStyle: 'solid', outlineColor: color('accessibility/focusRing/border'),
  outlineWidth: geometry('accessibility/focusRing/borderWidth'), outlineOffset: geometry('accessibility/focusRing/offset'),
};
export const controlTransition = { transitionProperty: 'background-color, color, border-color', transitionDuration: '120ms', transitionTimingFunction: 'cubic-bezier(0.4,0,0.2,1)' };
export const press = { transitionDuration: '80ms', transitionTimingFunction: 'cubic-bezier(0.4,0,1,1)' };
const disabled = { cursor: 'not-allowed', transitionDuration: '0ms' };
const full = radius('full');
const font = (row: string, fields = ['fontFamily', 'fontWeight', 'fontSize', 'lineHeight', 'letterSpacing']) =>
  Object.fromEntries(fields.map(field => [field, { token: 'typography/' + row, field }]));
const choices = (values: readonly string[]) => Object.fromEntries(values.map(value => [value, {}]));
const sizes = (values: readonly string[], make: (size: string) => SlotStyles) =>
  Object.fromEntries(values.map(size => [size, make(size)]));
const surfacePath = (intent: string, treatment: string, prominence: string, state: string) =>
  '/intent/' + intent + '/treatment/' + treatment + (prominence ? '/prominence/' + prominence : '') + '/state/' + state + '/';
const surface = (intent: string, treatment: string, state: string, channel = 'background') =>
  ref(SURFACE_MODEL_ROOT + surfacePath(intent, treatment, 'low', state) + channel);
const activeFill = ref(SURFACE_MODEL_ROOT + surfacePath('action', 'solid', 'high', 'default') + 'background');
const blur = (treatment: string) => ref('effect/background/surface/treatment/' + treatment + '/blur');

// Parent geometry is captured at the containing slot, before applying the child radius.
const harmonic = calc('max', 0, calc('subtract', input('parentRadius'),
  calc('min', input('parentInset'), calc('max', 0, calc('divide', calc('subtract', input('parentHeight'), input('height')), 2)))));
const radiusChoices = (slot: string) => ({
  system: {}, full: { [slot]: { borderRadius: full } }, harmonic: { [slot]: { borderRadius: harmonic } },
});

function recipe(base: SlotStyles, size: RecipeStyles['size'], defaults: RecipeStyles['defaults'],
  variants: RecipeStyles['variants'], states: RecipeStyles['states']): RecipeStyles {
  return { base, size, defaults: { state: 'default', ...defaults }, variants, states,
    statePriority: Object.keys(states), compoundVariants: [] };
}

function icon(): RecipeStyles {
  return recipe({ root: { display: 'inline-block', flexShrink: 0, color: 'inherit' } },
    sizes(ICON_SIZES, size => ({ root: square(geometry('icon/size/' + size + '/size')) })),
    { ...iconDefaults }, {}, { default: {} });
}

export interface ControlDomain {
  intents:readonly string[]
  levels:readonly string[]
  defaultIntent?:string
  defaultProminence?:string
}
function button(domain?: ControlDomain): RecipeStyles {
  const intents=domain?.intents??SURFACE_INTENTS
  const levels=domain?.levels??PROMINENCES
  const styles = recipe({
    root: { ...inline, boxSizing: 'border-box', cursor: 'pointer', borderStyle: 'none',
      strokePlacement: 'inside', ...font('label-md'), ...controlTransition },
    label: { ...inline, gap: 'inherit', minWidth: 0 }, leading: side, trailing: side,
    icon: { ...inline, color: 'inherit' },
  }, sizes(CONTROL_SIZES, size => {
    const height = control(size, 'height');
    const padding = control(size, 'paddingBlock');
    return {
      root: { height, minHeight: height, gap: control(size, 'gap'), paddingInline: padding,
        paddingBlock: padding, borderRadius: control(size === 'md' ? 'lg' : size, 'radius'),
        ...(size === 'xl' ? font('label-lg', ['fontSize', 'lineHeight']) : {}) },
      icon: square(calc(size === 'xl' ? 'add' : 'subtract', ref('sizing/4'), space(2))),
    };
  }), { ...buttonDefaults, density: 'default', motion: 'normal' }, {
    intent: choices(intents), prominence: choices(levels),
    treatment: Object.fromEntries(surfaceTreatments(domain).map(t => [t, { root: { backdropBlur: blur(t) } }])),
    density: Object.fromEntries(['compact', 'default', 'comfortable'].map((d, i) => [d, { root: { strokeWidth: ref('strokeWidth/' + (i + 1)) } }])),
    radiusStrategy: radiusChoices('root'), motion: choices(['normal', 'reduced']),
    insetInlineStart: choices(insets), insetInlineEnd: choices(insets),
  }, { default: {}, selected: {}, hover: {}, focused: { root: ring }, pressed: { root: press }, disabled: { root: disabled } });

  for (const size of CONTROL_SIZES) for (const edge of ['Start', 'End']) {
    styles.compoundVariants.push({ when: { size, ['insetInline' + edge]: 'default' },
      set: { root: { ['paddingInline' + edge]: control(size, 'paddingInline') } } });
  }
  if (domain?.defaultIntent) styles.defaults.intent=domain.defaultIntent;
  for (const intent of intents) for (const treatment of surfaceTreatments(domain))
    for (const prominence of levels.length?levels:['']) for (const state of styles.statePriority) {
      const path = SURFACE_MODEL_ROOT + surfacePath(intent, treatment, prominence, state);
      styles.compoundVariants.push({ when: { intent, treatment, prominence, state }, set: {
        root: { background: ref(path + 'background'), color: ref(path + 'foreground'), strokeColor: ref(path + 'border') },
      } });
    }
  styles.compoundVariants.push({ when: { motion: 'reduced' }, set: { root: { transitionDuration: '0ms' } } });
  return styles;
}

function field(domain?: ControlDomain): RecipeStyles {
  const levels=domain?.levels??inputAxes.prominence
  const styles = recipe({
    root: { display: 'flex', alignItems: 'center', width: '100%', minWidth: 0, borderStyle: 'solid', borderWidth: stroke },
    input: { display: 'block', flex: 1, width: '100%', minWidth: 0, height: '100%', borderWidth: 0,
      borderRadius: 'inherit', outlineStyle: 'none', background: 'transparent', ...font('label-md') },
    leading: side, trailing: side, icon: { color: 'inherit' }, placeholder: { opacity: 1 },
    label: { ...font('label-md'), color: text('primary') }, description: { ...font('body-sm'), color: text('secondary') },
    message: { ...font('body-sm') }, clear: { display: 'none' }, stepper: { display: 'none' },
    stepButton: { outlineOffset: '-2px' },
  }, sizes(inputAxes.size, size => ({
    root: { minHeight: size === 'sm' ? calc('add', control(size, 'height'), space(2)) : control(size, 'minHeight'),
      height: size === 'sm' ? calc('add', control(size, 'height'), space(2)) : control(size, 'height'),
      gap: control(size, 'gap'), paddingBlock: space(4), paddingInlineStart: space(size === 'sm' ? 6 : 5), paddingInlineEnd: space(5),
      borderRadius: radius(size === 'sm' ? 1 : 2) },
    input: { paddingInlineStart: size === 'sm' ? 0 : space(6), paddingInlineEnd: size === 'sm' ? 0 : space(4), ...(size === 'sm' ? font('label-sm') : {}) },
    icon: square(geometry('icon/size/md/size')),
  })), { ...inputDefaults, validation: 'none', radiusStrategy: 'system', filled: 'false', density: 'default', type: 'text', as: 'input' }, {
    ...(domain && {presentation: choices(inputPresentations)}),
    intent: choices(domain?.intents??inputAxes.intent), treatment: choices(surfaceTreatments(domain)), prominence: choices(levels),
    density: choices(['default', 'compact', 'comfortable']),
    as: { input: {}, button: { input: { height: 'auto', textAlign: 'start', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } } },
    type: { text: {}, number: { root: { columnGap: space(2) }, input: { appearance: 'textfield', paddingInlineEnd: 0 } } },
    validation: choices(['none', 'success', 'invalid', 'warning']), radiusStrategy: radiusChoices('root'), filled: choices(['false', 'true']),
  }, { default: {}, hover: {}, focused: { root: ring }, pressed: {}, disabled: { root: disabled } });
  for (const size of ['md', 'lg']) for (const density of ['compact', 'comfortable']) {
    styles.compoundVariants.push({ when: { size, density, radiusStrategy: 'system' },
      set: { root: { borderRadius: calc('divide', calc('add', radius(1), radius(2)), 2) } } });
  }
  styles.compoundVariants.push(
    { when: { as: 'input', type: 'number' }, set: { stepper: { display: 'grid', flex: 'none' } } },
    { when: { as: 'input', type: 'number', size: 'sm' }, set: {
      stepButton: { height: calc('min', ref('sizing/4'), calc('subtract', calc('divide', input('height'), 2), space(1))) },
    } },
  );
  if (domain) {
    styles.defaults.presentation='primary'
    delete styles.defaults.intent
    if(domain.defaultIntent)styles.defaults.intent=domain.defaultIntent
  }
  const modes: {intent?:string;validation?:string}[] = [
    {}, ...(domain?.intents??['accent']).map(intent=>({intent})),
    {validation:'success',intent:'success'}, {validation:'invalid',intent:'danger'}, {validation:'warning',intent:'warning'}
  ]
  for (const treatment of surfaceTreatments(domain)) for (const prominence of levels.length?levels:['']) {
    for (const state of styles.statePriority) {
      // Internal slot first, then the explicit semantic choice and finally validation.
      for (const {intent,validation} of modes) {
        if (validation && state === 'disabled') continue;
        const path = (fill: string, channel: string) => domain && !intent
          ? ref(internalSlot('input',fill,state,channel))
          : ref(SURFACE_MODEL_ROOT + surfacePath(intent ?? 'neutral', fill, prominence, state) + channel);
        const background = path(treatment, 'background');
        const foreground = path(treatment, 'foreground');
        const borderColor = path(validation ? 'solid' : treatment, 'border');
        const when: Record<string, string> = { treatment, prominence, state };
        if (validation) when.validation = validation;
        else if (intent) when.intent = intent;
        styles.compoundVariants.push({ when, set: {
          root: { background, color: foreground, borderColor, backdropBlur: blur(treatment) },
          input: { color: foreground, caretColor: foreground }, placeholder: { color: foreground },
          icon: { color: foreground }, message: { color: foreground },
        } });
      }
    }
  }
  styles.compoundVariants.push({ when: { state: 'focused', filled: 'true' }, set: { clear: { display: 'inline-flex' } } });
  return styles;
}

function slider(): RecipeStyles {
  const thumb = geometry('thumb/size/md/crossAxisSize');
  const thickness = geometry('track/size/md/thickness');
  return recipe({
    root: { display: 'flex', alignItems: 'center', background: 'transparent', cursor: 'pointer', margin: 0 },
    track: { width: '100%', background: color('track/background') },
    activeTrack: { width: input('progress'), background: activeFill },
    thumb: { background: color('thumb/background'), borderColor: color('thumb/border'), borderStyle: 'solid', inlinePosition: input('progress') },
    label: { ...font('label-md'), color: text('primary') },
  }, { md: {
    root: { height: thumb, borderRadius: full },
    track: { height: thickness, borderRadius: 'inherit' }, activeTrack: { height: thickness, borderRadius: 'inherit' },
    thumb: { ...square(thumb), borderRadius: 'inherit', borderWidth: ref('strokeWidth/2'), marginTop: calc('divide', calc('subtract', thickness, thumb), 2) },
  } }, { size: 'md', radiusStrategy: 'full' }, { radiusStrategy: radiusChoices('root') },
  { default: {}, focused: { root: ring }, disabled: { root: disabled } });
}

function progress(): RecipeStyles {
  const track = color('track/background'), fill = activeFill;
  const styles = recipe({
    root: { display: 'block', width: '100%', overflow: 'hidden', borderWidth: 0, background: track },
    track: { background: track, height: '100%' }, fill: { background: fill, height: '100%', width: input('progress') },
  }, { md: { root: { height: space(4), borderRadius: full } } }, { size: 'md', motion: 'normal' },
  { motion: choices(['normal', 'reduced']) }, {
    default: {}, indeterminate: {
      fill: { display: 'none' },
      track: { background: calc('linearGradient', 'to right', track, '30%', fill, '45%', fill, '55%', track, '70%'),
        backgroundSize: '200% 100%', animationProperty: 'backgroundPosition', animationFrom: '0% 0', animationTo: '100% 0',
        animationDuration: '1280ms', animationTimingFunction: 'cubic-bezier(0.45,0,0.55,1)', animationDirection: 'alternate', animationIterationCount: 'infinite' },
    },
  });
  styles.compoundVariants.push({ when: { motion: 'reduced', state: 'indeterminate' }, set: { track: { animation: 'none', backgroundPosition: '50% 0' } } });
  return styles;
}

function segmented(domain?: ControlDomain): RecipeStyles {
  // The plain canvas indicator is a local style, independent of ControlSurface.
  const intents=domain?.intents??SURFACE_INTENTS
  const inset = space(4);
  const inner = { borderRadius: calc('max', 0, calc('subtract', input('rootRadius'), inset)) };
  const styles = recipe({
    root: { display: 'inline-flex', position: 'relative', flexWrap: 'wrap', maxWidth: '100%', boxSizing: 'border-box', isolation: 'isolate', width: 'fit-content', background: color('panel/background') },
    item: { ...inline, minWidth: 0, overflowWrap: 'anywhere', color: text('secondary'), cursor: 'pointer' },
    indicator: { position: 'absolute', zIndex: -1, pointerEvents: 'none', background: color('canvas/background'),
      width: input('selectedWidth'), height: input('selectedHeight'), translateX: input('selectedX'), translateY: input('selectedY'),
      transitionProperty: 'transform, width, height', transitionDuration: '200ms', transitionTimingFunction: 'cubic-bezier(0,0,0.2,1)' },
  }, sizes(['sm', 'md', 'lg'], size => ({
    root: { padding: inset, borderRadius: calc('add', calc('divide', control(size, 'height'), 2), inset) },
    item: { ...font(size === 'sm' ? 'label-sm' : 'label-md'), minHeight: control(size, 'height'), paddingBlock: 0,
      paddingInline: control(size, 'paddingInline'), gap: control(size, 'gap'), borderRadius: full },
    indicator: { borderRadius: full },
  })), { size: 'lg', intent: 'neutral', orientation: 'horizontal', widthStrategy: 'auto', radiusStrategy: 'capsule', motion: 'normal' }, {
    orientation: { horizontal: {}, vertical: { root: { flexDirection: 'column' } } },
    widthStrategy: { auto: {}, fill: { root: { width: '100%' } } },
    intent: Object.fromEntries(intents.map(intent => [intent, {
      indicator: { background: intent === 'neutral' ? color('canvas/background') : surface(intent, 'solid', 'default') },
    }])),
    radiusStrategy: { capsule: {}, full: {}, system: { root: { borderRadius: radius(2) }, item: inner, indicator: inner },
      harmonic: { root: { borderRadius: harmonic }, item: inner, indicator: inner } },
    motion: { normal: {}, reduced: { indicator: { transitionDuration: '0ms' } } },
  }, { default: {}, selected: { item: { color: text('primary') } }, focused: { item: { ...ring, outlineOffset: '-2px' } },
    disabled: { item: { cursor: 'not-allowed', opacity: 0.5 } } });
  styles.compoundVariants.push({ when: { orientation: 'horizontal', widthStrategy: 'fill' }, set: { item: { flex: '1 1 0' } } });
  for (const intent of intents) {
    if (intent !== 'neutral') styles.compoundVariants.push({ when: { intent, state: 'selected' },
      set: { item: { color: surface(intent, 'solid', 'default', 'foreground') } } });
  }
  return styles;
}

function list(select: boolean): RecipeStyles {
  const trigger = selectTrigger();
  const panel = select ? 'content' : 'root';
  const inset = select ? space(2) : composed('popover/inset');
  const itemRadius = control('lg', 'radius');
  const styles = recipe({
    ...(select ? {
      root: { minWidth: 0 }, label: { position: 'absolute', overflow: 'hidden', clipPath: 'inset(50%)' },
      trigger: trigger.base,
      indicator: { ...inline, flex: 'none' },
    } : {}),
    [panel]: { display: 'flex', flexDirection: 'column', boxSizing: 'border-box', overflow: 'auto',
      minWidth: input('referenceWidth'), maxHeight: calc('min', input('availableHeight'), select ? '80vh' : '60vh'),
      background: composed('popover/background'), borderStyle: 'solid', borderColor: composed('popover/border'),
      color: text('primary'), backdropBlur: ref('effect/background/popover/blur') },
    positioner: { zIndex: 2100 }, groupLabel: { color: text('secondary'), ...font('caption-md') },
    separator: { background: color('separator/strong') },
    item: { display: 'flex', alignItems: 'center', width: '100%', cursor: 'pointer', textAlign: 'start',
      borderWidth: 0, background: 'transparent', color: text('primary'), ...font('label-md'), ...controlTransition },
    leading: side, trailing: side, itemLabel: { flex: 1, minWidth: 0, overflowWrap: 'anywhere' },
    meta: { color: text('secondary'), ...font('caption-md', ['fontSize']), whiteSpace: 'nowrap' },
  }, { md: {
    ...(select ? { label: square('1px'), trigger: trigger.md } : {}),
    [panel]: { padding: inset, borderWidth: stroke, gap: composed('popover/gap'),
      borderRadius: calc('max', composed('popover/radius'), calc('add', itemRadius, inset)) },
    item: { minHeight: control('md', 'height'), paddingInline: control('md', 'paddingInline'), paddingBlock: 0, gap: space(7), borderRadius: itemRadius },
    separator: { height: stroke }, groupLabel: { paddingBlock: space(5), paddingInline: control('md', 'paddingInline') },
  } }, { size: 'md', radiusStrategy: 'system', motion: 'normal' }, {
    radiusStrategy: radiusChoices(select ? 'trigger' : 'item'), motion: choices(['normal', 'reduced']),
  }, {
    default: {}, hover: { item: { background: surface('neutral', 'transparent', 'hover') } },
    selected: { item: { background: surface('accent', 'solid', 'selected'), color: surface('accent', 'solid', 'selected', 'foreground') }, meta: { color: 'inherit' } },
    focused: { [select ? 'trigger' : 'item']: ring }, highlighted: { item: { ...ring, outlineOffset: '-2px' } },
    pressed: { item: press }, disabled: { item: { ...disabled, background: 'transparent', color: text('disabled') } },
  });
  styles.compoundVariants.push({ when: { motion: 'reduced' }, set: { item: { transitionDuration: '0ms' } } });
  return styles;
}

function tree(): RecipeStyles {
  return recipe({
    root: { display: 'flex', flexDirection: 'column' },
    item: { display: 'flex', alignItems: 'center', cursor: 'pointer', background: 'transparent', color: text('primary') },
    label: { ...font('body-md'), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 },
    indicator: { ...inline, color: 'inherit' }, icon: { ...inline, color: 'inherit' },
  }, { md: {
    root: { gap: geometry('view/gap/size/sm') },
    item: { minHeight: geometry('item/size/md/height'), borderRadius: geometry('item/size/md/radius'),
      gap: composed('item/gap'), paddingInlineStart: calc('add', composed('item/inset'), calc('multiply', input('depth'), geometry('icon/size/md/size'))),
      paddingInlineEnd: composed('item/inset') },
    indicator: square(geometry('indicator/size/md/size')), icon: square(geometry('icon/size/md/size')),
  } }, { size: 'md', expanded: 'false' }, { expanded: { false: {}, true: { indicator: { rotate: '90deg' } } } }, {
    default: {}, hover: { item: { background: surface('neutral', 'transparent', 'hover') } },
    selected: { item: { background: surface('accent', 'subtle', 'selected'), color: surface('accent', 'subtle', 'selected', 'foreground') } },
    focused: { item: ring }, disabled: { item: { ...disabled, color: text('disabled') } },
  });
}

function picker(): RecipeStyles {
  const grid = { display: 'grid', minWidth: 0 };
  const styles = recipe({
    root: { overflow: 'auto', borderStyle: 'solid', borderColor: color('separator/default'), color: text('primary'),
      background: color('sidebar/mode/default/background'), ...font('body-md', ['fontFamily']) },
    positioner: { zIndex: 2000 }, header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
    body: grid, controls: grid, channels: { ...grid, gridTemplateColumns: 'repeat(3,minmax(0,1fr))' },
    alpha: { ...grid, alignItems: 'center' }, slider: { ...grid, alignItems: 'center' },
    track: { width: '100%', borderStyle: 'solid', borderColor: color('separator/default'), cursor: 'ew-resize', background: input('channelGradient') },
    thumb: { background: 'transparent', borderStyle: 'solid', borderColor: 'white', boxShadow: '0 0 0 1px #0008', inlinePosition: input('progress') },
    trigger: { ...inline, justifyContent: 'space-between' }, hex: font('code-md', ['fontFamily']), swatch: { background: input('selectedColor') },
  }, { md: {
    root: { width: '296px', maxWidth: 'calc(100vw - 24px)', maxHeight: 'calc(100dvh - 24px)', padding: space(7), borderWidth: stroke,
      borderRadius: radius(4), boxShadow: '0 12px 40px #0003', fontSize: '12px' },
    header: { gap: space(7), marginBottom: space(7) }, body: { gap: space(7) }, controls: { gap: space(7) },
    channels: { gap: space(6) }, alpha: { gap: space(4), gridTemplateColumns: '1fr 90px' },
    slider: { gridTemplateColumns: '70px minmax(0,1fr)', gap: space(6) },
    track: { height: ref('sizing/4'), borderWidth: stroke, borderRadius: radius(2) },
    thumb: { ...square(ref('sizing/4')), borderWidth: '2px', borderRadius: full },
    swatch: { ...square(ref('sizing/5')), borderRadius: radius(1) },
  } }, { size: 'md', orientation: 'vertical', viewport: 'narrow', trigger: 'button' }, {
    orientation: choices(['vertical', 'horizontal']), viewport: choices(['narrow', 'wide']),
    trigger: { button: {}, swatch: { trigger: { minWidth: 0, minHeight: 0, padding: 0, background: 'transparent', boxShadow: 'none' } } },
  }, { default: {}, focused: { track: ring }, disabled: { trigger: disabled } });
  styles.compoundVariants.push({ when: { orientation: 'horizontal', viewport: 'wide' },
    set: { root: { width: '540px' }, body: { gridTemplateColumns: '1fr 1fr', alignItems: 'start' } } });
  return styles;
}

function group(): RecipeStyles {
  return recipe({ root: { display: 'flex', minWidth: 0 } }, { md: {} },
    { size: 'md', ...groupDefaults }, {
      orientation: { vertical: { root: { flexDirection: 'column' } }, horizontal: { root: { flexDirection: 'row' } } },
      gap: sizes(groupAxes.gap, gap => ({ root: { gap: geometry('view/gap/size/' + gap) } })),
      widthStrategy: { fill: { root: { width: '100%' } }, auto: { root: { width: 'fit-content' } } },
    }, { default: {} });
}

function split(): RecipeStyles {
  const pane = { minWidth: 0, minHeight: 0, flex: 1, overflow: 'auto' };
  return recipe({
    root: { display: 'flex', width: '100%', height: '100%' },
    primary: { ...pane, background: color('view/primary/background') },
    secondary: { ...pane, background: color('view/secondary/background') },
  }, { md: { root: { gap: geometry('view/gap/size/md') },
    primary: { padding: geometry('view/inset/size/md') }, secondary: { padding: geometry('view/inset/size/md') } } },
  { size: 'md', viewport: 'desktop' }, { viewport: {
    desktop: { root: { flexDirection: 'row' } }, mobile: { root: { flexDirection: 'column' } },
  } }, { default: {} });
}

const definitions: Record<string, (domain?:ControlDomain) => RecipeStyles> = {
  Button: button, Input: field, Icon: icon, Slider: slider, Progressbar: progress, SegmentedControl: segmented,
  Menu: () => list(false), Select: () => list(true), Tree: tree, ColorPicker: picker, Group: group, SplitView: split,
};
export function componentStyles(id: string,domain?:ControlDomain): RecipeStyles {
  if (!Object.hasOwn(definitions, id)) throw new Error('Missing visual recipe for ' + id);
  const styles=definitions[id](domain);
  if(domain){
    // Follow the control slot. Popup panels, tracks, separators and the locally
    // calibrated Select trigger keep their own explicit contracts.
    const slot=({Button:'root',Input:'root',Slider:'thumb',SegmentedControl:'item',ColorPicker:'trigger'} as Record<string,string>)[id]
    if(slot){
      for(const [size,parts] of Object.entries(styles.size)){
        const fields=parts[slot]??={}
        fields.boxSizing='border-box'
        fields[id==='Button'?'strokeWidth':'borderWidth']=control(size,'borderWidth')
      }
      if(id==='Input')delete styles.base.root.borderWidth
      if(id==='Button')for(const fields of Object.values(styles.variants.density))delete fields.root.strokeWidth
    }
  }
  if(domain && id==='SegmentedControl' && !domain.intents.includes(styles.defaults.intent))delete styles.defaults.intent;
  if(domain?.defaultProminence && styles.variants.prominence)styles.defaults.prominence=domain.defaultProminence;
  if(domain && !domain.levels.length && styles.variants.prominence){
    delete styles.variants.prominence;
    delete styles.defaults.prominence;
    for(const rule of styles.compoundVariants)delete rule.when.prominence;
  }
  return styles;
}

export function cardStyles(intents:readonly string[],treatments:readonly string[],states:readonly string[],materials:string[]){
  const styles=recipe({root:{boxSizing:'border-box',strokePlacement:'inside',strokeWidth:stroke}},
    sizes(['sm','md','lg'],size=>{
      const path='card/size/'+size+'/'
      return {root:{paddingInline:geometry(path+'paddingInline'),paddingBlock:geometry(path+'paddingBlock'),borderRadius:geometry(path+'radius')}}
    }),{size:'md',intent:'neutral',treatment:'solid',material:'none'},
    {intent:choices(intents),treatment:choices(treatments),material:choices(materials)},choices(states))
  if(states.includes('focused'))styles.states.focused={root:ring}
  for(const intent of intents)for(const treatment of treatments)for(const state of states){
    const root='cardSurface'+surfacePath(intent,treatment,'',state)
    styles.compoundVariants.push({when:{intent,treatment,state},set:{root:{
      background:color(root+'background'),color:color(root+'foreground'),strokeColor:color(root+'border')
    }}})
  }
  return styles
}
