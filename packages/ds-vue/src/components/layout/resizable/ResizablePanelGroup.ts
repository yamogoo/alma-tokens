import { cloneVNode, defineComponent, Fragment, h, onBeforeUnmount, onMounted, ref, useId, type PropType, type VNode } from 'vue'
import ResizeBounding from 'vue3-resize-bounding'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import '../../../styles/recipes/resizable.scss'

const base = dsPrefix + '-resizable'

export const ResizablePanel = defineComponent({
  name: 'ResizablePanel',
  props: { defaultSize: Number, minSize: Number },
  setup(_, { slots }) {
    return () => h('div', { class: base + '__panel', 'data-slot': 'resizable-panel' }, slots.default?.())
  },
})

export const ResizableHandle = defineComponent({
  name: 'ResizableHandle',
  props: { withHandle: Boolean, disabled: Boolean, label: String },
  setup(props, { slots }) {
    return () => h('div', {
      class: base + '__handle', 'data-slot': 'resizable-handle', role: 'separator',
      tabindex: props.disabled ? -1 : 0, 'aria-disabled': props.disabled, 'aria-label': props.label,
    }, slots.default?.() ?? (props.withHandle ? h('span', { class: base + '__grip', 'aria-hidden': true }) : undefined))
  },
})

function flatten(nodes: VNode[]): VNode[] {
  return nodes.flatMap(node => node.type === Fragment ? flatten(node.children as VNode[]) : [node])
}

function numberProp(panel: VNode, key: 'defaultSize' | 'minSize') {
  const value = panel.props?.[key] ?? panel.props?.[key.replace('Size', '-size')]
  return Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : undefined
}

// Allocate the remaining space proportionally, freezing panels that hit their minimum.
function distribute(weights: number[], minimums: number[]) {
  const sum = minimums.reduce((a, b) => a + b, 0)
  if (sum >= 100) return minimums.map(value => 100 * value / sum)
  const sizes = [...minimums]
  let free = 100
  let pending = weights.map((_, i) => i)
  while (pending.length) {
    const weight = pending.reduce((total, i) => total + weights[i], 0)
    const share = (i: number) => weight ? free * weights[i] / weight : free / pending.length
    const fixed = pending.filter(i => share(i) < minimums[i])
    if (!fixed.length) {
      for (const i of pending) sizes[i] = share(i)
      break
    }
    for (const i of fixed) free -= minimums[i]
    pending = pending.filter(i => !fixed.includes(i))
  }
  return sizes
}

export const ResizablePanelGroup = defineComponent({
  name: 'ResizablePanelGroup',
  props: {
    orientation: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
    size: Array as PropType<number[]>,
    disabled: Boolean,
  },
  emits: { 'update:size': (_value: number[]) => true },
  setup(props, { emit, slots }) {
    const id = useId()
    const root = ref<HTMLElement>()
    const local = ref<number[]>()
    const width = ref(0)
    const height = ref(0)
    const rtl = ref(false)
    let observer: ResizeObserver | undefined
    onMounted(() => {
      const element = root.value!
      function measure() {
        width.value = element.clientWidth
        height.value = element.clientHeight
        rtl.value = getComputedStyle(element).direction === 'rtl'
      }
      measure()
      observer = new ResizeObserver(measure)
      observer.observe(element)
    })
    onBeforeUnmount(() => observer?.disconnect())

    return () => {
      const children = flatten(slots.default?.() ?? [])
      const panels = children.filter(child => child.type === ResizablePanel)
      const handles = children.filter(child => child.type === ResizableHandle)
      const vertical = props.orientation === 'vertical'
      const extent = vertical ? height.value : width.value
      const defaults = panels.map(panel => numberProp(panel, 'defaultSize'))
      const unspecified = defaults.filter(n => n === undefined).length
      const remainder = 100 - defaults.reduce<number>((total, n) => total + (n ?? 0), 0)
      const model = props.size ?? local.value
      const weights = defaults.map((n, i) => model?.length === panels.length && Number.isFinite(model[i])
        ? Math.max(0, model[i]) : n ?? Math.max(0, remainder) / unspecified)
      const minimums = panels.map(panel => numberProp(panel, 'minSize') ?? 0)
      const sizes = distribute(weights, minimums)
      const content = panels.map((panel, i) => {
        const panelId = panel.props?.id ?? id + '-' + i
        const body = cloneVNode(panel, { id: panelId })
        if (i === panels.length - 1) return body
        const handle = handles[i] ?? h(ResizableHandle, { label: 'Resize panel ' + (i + 1) })
        const disabled = props.disabled || !!handle.props?.disabled || handle.props?.disabled === ''
        const pair = sizes[i] + sizes[i + 1]
        const min = Math.min(minimums[i], sizes[i])
        const max = Math.max(sizes[i], pair - minimums[i + 1])
        function change(value: number) {
          if (disabled || !Number.isFinite(value)) return
          const next = sizes.slice()
          next[i] = Math.min(max, Math.max(min, value))
          next[i + 1] = pair - next[i]
          local.value = next
          emit('update:size', next)
        }
        function onKeydown(event: KeyboardEvent) {
          const step = event.shiftKey ? 10 : 1
          const delta = rtl.value && !vertical ? -step : step
          const keys: Record<string, number> = {
            Home: min, End: max,
            [vertical ? 'ArrowUp' : 'ArrowLeft']: sizes[i] - delta,
            [vertical ? 'ArrowDown' : 'ArrowRight']: sizes[i] + delta,
          }
          if (!(event.key in keys) || disabled) return
          event.preventDefault()
          change(keys[event.key])
        }
        const separator = cloneVNode(handle, {
          disabled, onKeydown, 'aria-controls': panelId, 'aria-orientation': vertical ? 'horizontal' : 'vertical',
          'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': sizes[i],
          'aria-valuetext': Math.round(sizes[i]) + '%',
        })
        const pixels = extent ? sizes[i] * extent / 100 : undefined
        function resize(px: number) { if (extent) change(px * 100 / extent) }
        return h(ResizeBounding, {
          key: panel.key ?? panelId, class: base + '__bound', disabled,
          directions: vertical ? 'b' : rtl.value ? 'l' : 'r',
          options: { prefix: base + '__drag-' },
          style: extent ? undefined : { flexBasis: sizes[i] + '%' },
          ...(vertical ? { height: pixels, 'onUpdate:height': resize } : { width: pixels, 'onUpdate:width': resize }),
        }, { default: () => [body, separator] })
      })
      return h('div', {
        ref: root, class: base, 'data-slot': 'resizable-panel-group', 'data-orientation': props.orientation,
      }, content)
    }
  },
})
