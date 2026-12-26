import {inputAxes} from '@alma-tokens/tokens/recipe-facets'
import { metric } from '../../../storybook/metric'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { expect } from 'storybook/test'
import { ref, watch } from 'vue'
import Input from './Input.vue'
import TextInput from '../text-input/TextInput.vue'
import PasswordInput from '../password-input/PasswordInput.vue'
import NumberInput from '../number-input/NumberInput.vue'
import ColorInput from '../color-input/ColorInput.vue'
import SearchInput from '../search-input/SearchInput.vue'
import SearchField from '../search-input/SearchField.vue'
import OpacityInput from '../opacity-input/OpacityInput.vue'
import InputGroup from '../input-group/InputGroup.vue'
import IconButton from '../../actions/icon-button/IconButton.vue'
const meta = {
  id: 'alma-input',
  title: 'Components/Forms/Input',
  component: Input,
  parameters: {
    docs: {
      description: {
        component:
          'Base native input with independent intent, treatment and prominence. Solid uses a fill, subtle uses a subtle Surface, and transparent leaves the underlying surface visible. Supports v-model, defaultValue, validation, disabled and readonly states. Leading and actions slots compose wrappers.',
      },
    },
  },
  args: { 'aria-label': 'Input' },
  argTypes: {
    intent: { control: 'inline-radio', options: ['primary', 'plain', 'accent'] },
    prominence: { control: 'inline-radio', options: ['low', 'medium', 'high'] },
    treatment: { control: 'inline-radio', options: [...inputAxes.treatment] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
  render: (args) => ({
    components: { Input },
    setup() {
      const value = ref(args.modelValue)
      watch(
        () => args.modelValue,
        (next) => {
          value.value = next
        },
      )
      return { args, value }
    },
    template: '<Input v-bind="args" v-model="value" />',
  }),
} as Meta<typeof Input>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const Solid: Story = { args: { treatment: 'solid', modelValue: 'Solid' } }
export const Outline: Story = { args: { treatment: 'outline', modelValue: 'Outline' } }
export const Subtle: Story = { args: { treatment: 'subtle', modelValue: 'Subtle' } }
export const Transparent: Story = { args: { treatment: 'transparent', modelValue: 'Transparent' } }
export const Filled: Story = { args: { modelValue: 'Value' } }
export const Error: Story = {
  // Known token contrast issue; tracked in CoreDS accessibility documentation.
  parameters: {
    a11y: { test: 'todo' },
    docs: {
      description: {
        story: 'Current validation foreground does not reach 4.5:1 on the light input surface.',
      },
    },
  },
  args: { modelValue: 'Invalid value', invalid: true },
}
export const Success: Story = {
  // Known token contrast issue; tracked in CoreDS accessibility documentation.
  parameters: {
    a11y: { test: 'todo' },
    docs: {
      description: {
        story: 'Current validation foreground does not reach 4.5:1 on the light input surface.',
      },
    },
  },
  args: { modelValue: 'Valid value', success: true },
}
export const Focused: Story = {
  play: async ({ canvasElement }) => {
    canvasElement.querySelector('input')?.focus()
  },
}
export const FilledFocused: Story = {
  args: { modelValue: 'Value' },
  play: async ({ canvasElement }) => {
    canvasElement.querySelector('input')?.focus()
  },
}
export const ErrorFocused: Story = {
  args: { modelValue: 'Invalid value', invalid: true },
  play: async ({ canvasElement }) => {
    canvasElement.querySelector('input')?.focus()
  },
}
export const Disabled: Story = { args: { modelValue: 'Read only example', disabled: true } }
export const Small: Story = {
  args: { size: 'sm', modelValue: 'Value' },
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>(`.${dsPrefix}-input`)!
    const style = getComputedStyle(root)
    await expect(root.getBoundingClientRect().height).toBe(metric(root, 'var($input-sm-height)'))
    await expect(style.borderRadius).toBe(metric(root, 'var($input-sm-radius)') + 'px')
    await expect(style.columnGap).toBe('normal')
    await expect(style.paddingInlineStart).toBe('8px')
    await expect(style.paddingInlineEnd).toBe('6px')
  },
}
export const SmallNumber: Story = {
  args: { size: 'sm', type: 'number', modelValue: '1' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const root = canvasElement.querySelector<HTMLElement>(`.${dsPrefix}-input`)!
    const stepper = root.querySelector<HTMLElement>(`.${dsPrefix}-input__number-stepper`)!
    const densityScope = root.parentElement!
    try {
      for (const [density, height] of [['compact', 26], ['comfortable', 38]] as const) {
        densityScope.dataset.density = density
        const bounds = root.getBoundingClientRect()
        const stepperBounds = stepper.getBoundingClientRect()
        await expect(bounds.height).toBe(height)
        await expect(stepperBounds.top).toBeGreaterThanOrEqual(bounds.top)
        await expect(stepperBounds.bottom).toBeLessThanOrEqual(bounds.bottom)
      }
    } finally {
      delete densityScope.dataset.density
    }
    await userEvent.click(canvas.getByRole('button', { name: 'Increase value' }))
    await expect(canvas.getByRole('spinbutton')).toHaveValue(2)
  },
}
export const Large: Story = { args: { size: 'lg', modelValue: 'Value' } }
export const IconActions: Story = {
  render: () => ({
    components: { Input, IconButton },
    setup: () => ({ query: ref('Workspace') }),
    template: `<Input v-model="query" aria-label="Search query" style="max-width:24rem">
      <template #leading-slot><IconButton size="xs" name="reset" label="Reset query" @click="query = 'Workspace'" /></template>
      <template #trailing-slot><IconButton size="xs" name="close-small" label="Clear query" @click="query = ''" /></template>
    </Input>`,
  }),
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole('textbox', { name: 'Search query' })
    const reset = canvas.getByRole('button', { name: 'Reset query' })
    const clear = canvas.getByRole('button', { name: 'Clear query' })
    for (const button of [reset, clear]) {
      const { width, height } = button.getBoundingClientRect()
      const side = metric(button, 'min(var($size-4), calc(var($archetype-control-md-height) / 2 - var($spacing-2)))')
      await expect(width).toBe(side)
      await expect(height).toBe(side)
    }
    await userEvent.click(clear)
    await expect(field).toHaveValue('')
    await userEvent.click(reset)
    await expect(field).toHaveValue('Workspace')
  },
}
export const Aliases: Story = {
  args: { size: 'md' },
  render: (args) => ({
    components: { TextInput, PasswordInput, NumberInput, ColorInput, SearchInput, SearchField, OpacityInput, InputGroup },
    setup: () => ({
      args,
      text: ref('Text'),
      password: ref('password'),
      number: ref(1),
      color: ref('#00c951'),
      search: ref('Search'),
      searchField: ref('Search field'),
      opacity: ref(0.5),
      group: ref('example.com'),
    }),
    template: `<div style="display:grid;gap:1rem;max-width:24rem">
      <TextInput v-model="text" :size="args.size" aria-label="Text" clear-label="Clear text" />
      <PasswordInput v-model="password" :size="args.size" aria-label="Password" show-label="Show password" hide-label="Hide password" />
      <NumberInput v-model="number" :size="args.size" aria-label="Number" :min="-10" :max="10" :step="0.5" />
      <ColorInput v-model="color" :size="args.size" aria-label="Color" picker-label="Choose color" />
      <SearchInput v-model="search" :size="args.size" aria-label="Search input" />
      <SearchField v-model="searchField" :size="args.size" aria-label="Search field" />
      <OpacityInput v-model="opacity" :size="args.size" />
      <InputGroup v-model="group" :size="args.size" aria-label="Website">
        <template #leading-slot>https://</template>
      </InputGroup>
    </div>`,
  }),
  play: async ({ args, canvasElement }) => {
    const size = args.size ?? 'md'
    const height = metric(canvasElement, 'var($archetype-control-' + size + '-height)')
    const fields = canvasElement.querySelectorAll<HTMLElement>(`.${dsPrefix}-input`)
    await expect(fields.length).toBe(8)
    for (const field of fields) {
      await expect(field.dataset.size).toBe(size)
      await expect(field.getBoundingClientRect().height).toBe(height)
    }
  },
}
export const SmallAliases: Story = { ...Aliases, args: { size: 'sm' } }

export const ReadOnly: Story = { args: { modelValue: 'Read only value', readonly: true } }
