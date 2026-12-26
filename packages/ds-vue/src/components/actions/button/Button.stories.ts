import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { expect, fn } from 'storybook/test'
import Button from './Button.vue'
import Icon from '../../data-display/icon/Icon.vue'
import Input from '../../forms/input/Input.vue'
import source from '../../../contracts/button.json'
type ButtonArgs = InstanceType<typeof Button>['$props'] & {
  onClick?: (event: MouseEvent) => void
}
const meta = {
  id: 'alma-button',
  title: 'Components/Actions/Button',
  component: Button,
  parameters: {
    docs: {
      description: {
        component:
          'CoreDS BaseButton: intent × treatment × prominence, sm/md/lg/xl, system/full radius, optional state preview and icon slots. Omit state for native hover/active/focus. pressed is the semantic toggle value. Legacy variant-only calls keep their existing appearance hooks; explicit intent or treatment opts into the current Figma surface model. Debug is authored only at high prominence.',
      },
    },
  },
  argTypes: {
    intent: { control: 'select', options: source.axes.intent },
    treatment: { control: 'inline-radio', options: source.axes.treatment },
    prominence: { control: 'inline-radio', options: source.axes.prominence },
    radiusStrategy: { control: 'inline-radio', options: source.axes.radiusStrategy },
    insetInlineStart: { control: 'inline-radio', options: source.axes.insetInlineStart },
    insetInlineEnd: { control: 'inline-radio', options: source.axes.insetInlineEnd },
    state: { control: 'select', options: [undefined, ...source.axes.state] },
    variant: {
      control: false,
      table: { category: 'Deprecated' },
      description: 'Legacy appearance alias. Use intent + treatment for the current surface model.',
    },
    size: { control: 'inline-radio', options: source.axes.size },
  },
  args: {
    size: 'lg',
    intent: 'accent',
    treatment: 'solid',
    prominence: 'high',
    radiusStrategy: 'system',
    insetInlineStart: 'insetVertical',
    insetInlineEnd: 'insetVertical',
    onClick: fn(),
  },
  render: (args) => ({
    components: { Button },
    setup: () => ({ args }),
    template: '<Button v-bind="args">Solve</Button>',
  }),
} satisfies Meta<ButtonArgs>
export default meta
type Story = StoryObj<typeof meta>
export const Solid: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const button = canvas.getByRole('button', { name: 'Solve' })
    await userEvent.click(button)
    await expect(args.onClick).toHaveBeenCalledOnce()

    const weight = `--${dsPrefix}-typography-label-md-fontweight`
    const previous = button.style.getPropertyValue(weight)
    try {
      button.style.setProperty(weight, '500')
      await expect(getComputedStyle(button).fontWeight).toBe('500')
    } finally {
      if (previous) button.style.setProperty(weight, previous)
      else button.style.removeProperty(weight)
    }
  },
}
export const Outline: Story = { args: { intent:'action', treatment:'outline' } }
export const Transparent: Story = { args: { intent: 'action', treatment: 'transparent' } }
export const Subtle: Story = { args: { treatment: 'subtle' } }
export const Small: Story = { args: { size: 'sm' } }
export const Medium: Story = { args: { size: 'md' } }
export const ExtraLarge: Story = {
  args: { size: 'xl' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Solve' })
    const scope = button.parentElement!
    const originalDensity = scope.getAttribute('data-density')
    const densities = [
      { name: 'default', height: 56, block: 12, gap: 12, radius: 12, stroke: 1 },
      { name: 'compact', height: 44, block: 8, gap: 8, radius: 8, stroke: 0.5 },
      { name: 'comfortable', height: 56, block: 16, gap: 16, radius: 16, stroke: 1.5 },
    ]
    const stroke = `--${dsPrefix}-button-surface-stroke`
    try {
      for (const density of densities) {
        scope.dataset.density = density.name
        const style = getComputedStyle(button)
        await expect(button.getBoundingClientRect().height).toBe(density.height)
        await expect(style.paddingInlineStart).toBe(style.paddingBlockStart)
        await expect(style.paddingBlockStart).toBe(`${density.block}px`)
        await expect(style.gap).toBe(`${density.gap}px`)
        await expect(style.borderRadius).toBe(`${density.radius}px`)
        await expect(style.getPropertyValue(stroke).trim()).toBe(`${density.stroke}px`)
      }

      scope.dataset.density = 'default'
      const overrides = {
        [`--${dsPrefix}-sizing-size-9`]: '60px',
        [`--${dsPrefix}-sizing-spacing-9`]: '28px',
        [`--${dsPrefix}-sizing-spacing-7`]: '14px',
        [`--${dsPrefix}-sizing-radius-3`]: '10px',
        [`--${dsPrefix}-sizing-strokewidth-2`]: '2px',
      }
      const previous = button.getAttribute('style')
      try {
        for (const [name, value] of Object.entries(overrides)) button.style.setProperty(name, value)
        const style = getComputedStyle(button)
        await expect(button.getBoundingClientRect().height).toBe(60)
        await expect(style.paddingInlineStart).toBe(style.paddingBlockStart)
        await expect(style.paddingBlockStart).toBe('14px')
        await expect(style.gap).toBe('14px')
        await expect(style.borderRadius).toBe('10px')
        await expect(style.getPropertyValue(stroke).trim()).toBe('2px')
      } finally {
        if (previous === null) button.removeAttribute('style')
        else button.setAttribute('style', previous)
      }
    } finally {
      if (originalDensity === null) scope.removeAttribute('data-density')
      else scope.setAttribute('data-density', originalDensity)
    }
  },
}
export const Capsule: Story = { args: { radiusStrategy: 'full' } }
export const Disabled: Story = { args: { disabled: true } }

export const Pressed: Story = { args: { state: 'pressed' } }
export const Selected: Story = { args: { pressed: true } }
export const Focused: Story = {
  play: ({ canvasElement }) => canvasElement.querySelector('button')?.focus(),
}
export const Icons: Story = {
  render: (args) => ({
    components: { Button, Icon },
    setup: () => ({ args }),
    template: `<Button v-bind="args"><template #leading-slot><Icon name="play" /></template>Solve<template #trailing-slot><Icon name="arrow-down" /></template></Button>`,
  }),
  play: async ({ canvasElement, args }) => {
    const button = canvasElement.querySelector('button')!
    const icons = button.querySelectorAll<HTMLElement | SVGElement>(`.${dsPrefix}-button__slot, .${dsPrefix}-button__slot > svg`)
    const size = args.size === 'xl' ? 18 : 16
    const expectSize = async (expected: number) => {
      for (const icon of icons) {
        const { width, height } = icon.getBoundingClientRect()
        await expect(width).toBe(expected)
        await expect(height).toBe(expected)
        const buttonRect = button.getBoundingClientRect()
        const iconRect = icon.getBoundingClientRect()
        await expect(Math.abs(iconRect.y + iconRect.height / 2 - buttonRect.y - buttonRect.height / 2)).toBeLessThan(0.5)
      }
    }
    await expect(icons.length).toBe(4)
    await expectSize(size)

    const foundationSize = `--${dsPrefix}-sizing-size-4`
    const previous = button.style.getPropertyValue(foundationSize)
    try {
      button.style.setProperty(foundationSize, '20px')
      await expectSize(size + 4)
    } finally {
      if (previous) button.style.setProperty(foundationSize, previous)
      else button.style.removeProperty(foundationSize)
    }
  },
}

export const ContentSlots: Story = {
  render: (args) => ({
    components: { Button },
    setup: () => ({ args }),
    template: `<Button v-bind="args"><template #leading-slot><span>New</span></template>Collection<template #trailing-slot><span>24 tokens</span></template></Button>`,
  }),
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'New Collection 24 tokens' })
    const trailing = button.querySelector<HTMLElement>('[data-slot=trailing]')!
    const content = trailing.firstElementChild!
    await expect(trailing.getBoundingClientRect().width).toBeGreaterThanOrEqual(content.getBoundingClientRect().width)
  },
}
export const ExtraLargeIcons: Story = { ...Icons, args: { size: 'xl' } }
export const WrappedIconSlots: Story = {
  render: (args) => ({
    components: { Button, Icon },
    setup: () => ({ args, sizes: source.axes.size }),
    template: `<div style="display:grid;justify-items:start">
      <Button v-for="size in sizes" :key="size" v-bind="args" :size="size">
        <template #leading-slot><Icon><Icon name="check" /></Icon></template>
        <Icon><Icon name="play" /></Icon>{{ size }}
        <template #trailing-slot><Icon><Icon name="arrow-down" /></Icon></template>
      </Button>
    </div>`,
  }),
  play: async ({ canvas }) => {
    const buttons = canvas.getAllByRole('button')
    await expect(buttons.length).toBe(source.axes.size.length)
    for (const button of buttons) {
      const bounds = button.getBoundingClientRect()
      const center = bounds.y + bounds.height / 2
      const slots = button.querySelectorAll(`.${dsPrefix}-button__slot, .${dsPrefix}-button__label`)
      await expect(slots.length).toBe(3)
      for (const slot of slots) {
        const wrapper = slot.firstElementChild!
        const icon = wrapper.querySelector('svg')!
        for (const element of [slot, wrapper, icon]) {
          const rect = element.getBoundingClientRect()
          await expect(Math.abs(rect.y + rect.height / 2 - center)).toBeLessThan(0.5)
        }
      }
    }
  },
}

export const IntentsAndTreatments: Story = {
  parameters: {
    // Authored Debug subtle/transparent foregrounds fall below AA in dark mode.
    a11y: { test: 'todo' },
  },
  render: (args) => ({
    components: { Button },
    setup: () => ({ args, intents: source.axes.intent, treatments: source.axes.treatment }),
    template: `<div style="display:grid;gap:16px">
      <div v-for="intent in intents" :key="intent" style="display:flex;flex-wrap:wrap;gap:12px;padding:12px;border-radius:16px">
        <Button v-for="treatment in treatments.filter(t => t !== 'outline' || (intent !== 'debug' && args.prominence !== 'medium'))" :key="treatment" v-bind="args" :intent="intent" :treatment="treatment">{{ intent }} / {{ treatment }}</Button>
      </div>
    </div>`,
  }),
}
export const SurfaceMatrix: Story = {
  parameters: {
    layout: 'padded',
    // Authored Debug pressed/selected/focused colors have known contrast issues.
    a11y: { test: 'todo' },
    docs: {
      description: {
        story:
          'All 450 authored color combinations from CoreDS. Each button uses its actual intent, treatment, prominence and state. Debug has high prominence only.',
      },
    },
  },
  render: (args) => ({
    components: { Button },
    setup: () => ({ args, variants: source.variants }),
    template: `<div style="display:grid;grid-template-columns:repeat(6,minmax(130px,1fr));gap:12px;max-width:1200px;overflow:auto" data-button-matrix>
      <div v-for="item in variants" :key="item.id" style="padding:8px">
        <Button :intent="item.intent" :treatment="item.treatment" :prominence="item.prominence" :state="item.state" :size="args.size" :radius-strategy="args.radiusStrategy">{{ item.state }}</Button>
        <p style="font-size:12px;margin:8px 0">{{ item.intent }} / {{ item.treatment }} / {{ item.prominence }}</p>
      </div>
    </div>`,
  }),
}
export const LegacyAppearance: Story = {
  args: {
    intent: undefined,
    treatment: undefined,
    prominence: undefined,
    radiusStrategy: undefined,
    variant: 'transparent',
  },
}

export const HarmonicRadius: Story = {
  render: () => ({
    components: { Button, Input },
    template: `<div data-harmonic-examples style="display:grid;justify-items:start;gap:var(--${dsPrefix}-sizing-spacing-7)">
      <Button as="div" size="lg" intent="neutral" treatment="subtle" aria-label="System parent">
        Button
        <template #trailing-slot><Button size="sm" intent="action" treatment="solid" radius-strategy="harmonic">Action</Button></template>
      </Button>
      <Button as="div" size="md" intent="neutral" treatment="subtle" radius-strategy="full" aria-label="Capsule parent">
        Button
        <template #trailing-slot><Button size="sm" intent="action" treatment="solid" radius-strategy="harmonic">Action</Button></template>
      </Button>
      <Input size="md" aria-label="Collection"><template #trailing-slot><Button size="sm" intent="action" treatment="transparent" radius-strategy="harmonic">Clear</Button></template></Input>
      <Button as="div" size="xl" intent="neutral" treatment="subtle" aria-label="Nested parent">
        <template #trailing-slot>
          <Button as="div" size="lg" intent="neutral" treatment="solid" radius-strategy="harmonic" aria-label="Middle control">
            <template #trailing-slot><Button size="sm" intent="action" treatment="solid" radius-strategy="harmonic">Action</Button></template>
          </Button>
        </template>
      </Button>
      <Button as="div" size="lg" intent="neutral" treatment="subtle" aria-label="Small parent radius" style="--${dsPrefix}-control-radius-base:var(--${dsPrefix}-sizing-radius-1)">
        <template #trailing-slot><Button size="sm" intent="action" treatment="solid" radius-strategy="harmonic">Action</Button></template>
      </Button>
      <Button size="sm" intent="action" treatment="solid" radius-strategy="harmonic">Standalone harmonic</Button>
      <Button size="sm" intent="action" treatment="solid" radius-strategy="system">Standalone system</Button>
    </div>`,
  }),
  play: async ({ canvasElement }) => {
    const container = canvasElement.querySelector<HTMLElement>('[data-harmonic-examples]')!
    const assertRadius = async (parent: HTMLElement, child: HTMLElement) => {
      const outer = getComputedStyle(parent)
      const inner = getComputedStyle(child)
      if (parent.classList.contains(`${dsPrefix}-button`)) {
        await expect(outer.paddingInlineEnd).toBe(outer.paddingBlockStart)
      }
      await expect(inner.paddingInlineStart).toBe(inner.paddingBlockStart)
      const height = parent.getBoundingClientRect().height
      const inset = Math.min(parseFloat(outer.paddingInlineEnd) + parseFloat(outer.borderInlineEndWidth),
        Math.max(0, (height - child.getBoundingClientRect().height) / 2))
      const expected = Math.max(0, Math.min(parseFloat(outer.borderTopLeftRadius), height / 2) - inset)
      await expect(parseFloat(inner.borderTopLeftRadius)).toBeCloseTo(expected, 3)
    }
    const children = Array.from(container.querySelectorAll<HTMLElement>(`.${dsPrefix}-button[data-radius-strategy="harmonic"]`))
    try {
      for (const density of ['default', 'compact', 'comfortable']) {
        container.dataset.density = density
        for (const child of children) {
          const parent = child.parentElement?.closest<HTMLElement>(`.${dsPrefix}-button, .${dsPrefix}-input`)
          if (parent) await assertRadius(parent, child)
        }
        const standalone = container.querySelectorAll<HTMLElement>(':scope > button')
        await expect(getComputedStyle(standalone[0]).borderRadius).toBe(getComputedStyle(standalone[1]).borderRadius)
      }
    } finally {
      delete container.dataset.density
    }
  },
}
