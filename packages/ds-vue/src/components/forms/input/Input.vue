<script setup lang="ts">
import { inputSelection } from '@alma-tokens/tokens/recipe-facets'
import { inputIntentBindings } from '../../../inputBindings'
import { ark } from '@ark-ui/vue/factory'
import { Field as ArkField } from '@ark-ui/vue/field'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, onMounted, onUpdated, ref, useAttrs, type CSSProperties, type ComponentPublicInstance } from 'vue'
import type { InputProps } from '../../../contracts/input'
import InputStepper from '../input-stepper/InputStepper.vue'

import { useAlmaTheme } from '../../../composables/useAlmaTheme'
export type { InputSize, InputTreatment } from '../../../contracts/visual'

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<InputProps>(),
  {
    modelValue: undefined,
    defaultValue: undefined,
    type: 'text',
    as: 'input',
    disabled: false,
    readonly: false,
    incrementLabel: 'Increase value',
    decrementLabel: 'Decrease value',
  },
)
const { components, theme } = useAlmaTheme()
const policy = computed(() => theme.value.overrides.controlSurface)
const selection = computed(() => {
  const intent = props.intent ?? (props.presentation ? undefined : components.value.Input.intent)
  return inputSelection(intent, props.presentation, policy.value ? policy.value.inputIntents ?? policy.value.intents : ['accent'])
})
const level = computed(() => {
  const policy = theme.value.overrides.controlSurface
  if ((props.treatment ?? components.value.Input.treatment)==='outline' && props.prominence==='medium')
    throw Error('Unavailable Outline prominence')
  if (!policy) return props.prominence ?? components.value.Input.prominence
  if (props.prominence === 'medium' || (!policy.prominence && props.prominence))
    throw Error('Unavailable ControlSurface prominence')
  return policy.prominence ? props.prominence ?? policy.prominence : undefined
})
const intentStyle = computed(() => policy.value && selection.value.intent
  ? inputIntentBindings(selection.value.intent, props.treatment ?? components.value.Input.treatment, level.value)
  : undefined)
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
defineSlots<{
  /** Replace the native field with a managed input, e.g. a PIN cell. */
  control?(): unknown
  /** Content before the native input, such as a prefix or icon. */
  'leading-slot'?(): unknown
  /** Content after the native input, such as a suffix or action. */
  'trailing-slot'?(): unknown
}>()
const surface = ref<ComponentPublicInstance>()
const input = ref<HTMLInputElement>(),
  local = ref(props.defaultValue ?? '')
const incrementBlocked = ref(false)
const decrementBlocked = ref(false)
const attrs = useAttrs()
const value = computed(() => props.modelValue ?? local.value)
const invalid = computed(
  () => props.invalid || attrs['aria-invalid'] === true || attrs['aria-invalid'] === 'true',
)
function update(event: Event) {
  local.value = (event.target as HTMLInputElement).value
  updateStepButtons()
  emit('update:modelValue', String(local.value))
}

function stepUnrestricted(field: HTMLInputElement, direction: 1 | -1) {
  const lower = field.min.trim() && Number.isFinite(Number(field.min)) ? Number(field.min) : -Infinity
  const upper = field.max.trim() && Number.isFinite(Number(field.max)) ? Number(field.max) : Infinity
  if (lower > upper) return

  const current = field.valueAsNumber
  const next = Math.min(upper, Math.max(lower, (Number.isNaN(current) ? 0 : current) + direction))
  if (Number.isFinite(next) && (Number.isNaN(current) || (next - current) * direction > 0)) {
    field.valueAsNumber = next
  }
}

function applyStep(field: HTMLInputElement, direction: 1 | -1) {
  // Native stepUp/stepDown throw for step="any".
  if (field.step.toLowerCase() === 'any') stepUnrestricted(field, direction)
  else if (direction === 1) field.stepUp()
  else field.stepDown()
}

function updateStepButtons() {
  const field = input.value
  if (field?.type !== 'number') return

  // Probe native stepping with the current attributes and value, without editing the field.
  const probe = field.cloneNode(false) as HTMLInputElement
  const current = field.value
  probe.value = current
  applyStep(probe, 1)
  incrementBlocked.value = probe.value === current
  probe.value = current
  applyStep(probe, -1)
  decrementBlocked.value = probe.value === current
}

onMounted(updateStepButtons)
onUpdated(updateStepButtons)

function stepNumber(direction: 1 | -1) {
  const field = input.value
  if (!field || field.type !== 'number' || field.readOnly || field.matches(':disabled')) return
  const previous = field.value
  applyStep(field, direction)
  if (field.value === previous) return
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
}

function nativeInput(): HTMLInputElement | undefined {
  return input.value ?? (surface.value?.$el as HTMLElement | undefined)?.querySelector<HTMLInputElement>(':scope > input') ?? undefined
}

function controlElement(): HTMLElement | undefined {
  return nativeInput() ?? (surface.value?.$el as HTMLElement | undefined)
}

function controlAttrs() {
  return Object.fromEntries(Object.entries(attrs).filter(([key]) =>
    key !== 'class' && key !== 'style' && (props.as !== 'button' || key !== 'placeholder'),
  ))
}

defineExpose({
  get input() { return nativeInput() },
  focus: () => controlElement()?.focus(),
  blur: () => controlElement()?.blur(),
  select: () => nativeInput()?.select(),
})
</script>
<template>
  <component
    :is="as === 'button' ? ark.button : ark.div"
    ref="surface"
    v-bind="as === 'button' ? controlAttrs() : {}"
    :type="as === 'button' ? 'button' : undefined"
    :disabled="as === 'button' ? disabled : undefined"
    :class="[`${dsPrefix}-input`, $attrs.class]"
    :style="[intentStyle, $attrs.style as CSSProperties]"
    :data-state="$attrs['data-state']"
    :data-size="size ?? components.Input.size"
    :data-radius-strategy="radiusStrategy"
    :data-type="type"
    :data-as="as"
    :data-disabled="disabled || undefined"
    :data-validation="invalid ? 'invalid' : success ? 'success' : warning ? 'warning' : 'none'"
    :data-intent="selection.intent ?? (policy ? undefined : selection.presentation)"
    :data-presentation="policy ? selection.presentation : undefined"
    :data-treatment="treatment ?? components.Input.treatment"
    :data-prominence="level"
    :data-filled="String(value).length > 0"
    :data-invalid="!!invalid"
    :data-success="!!success"
  >
    <span v-if="$slots['leading-slot']" :class="`${dsPrefix}-input__leading-slot`"><slot name="leading-slot" /></span>
    <span v-if="as === 'button'" :class="`${dsPrefix}-input__trigger-label`">{{ String(value).length ? value : $attrs.placeholder }}</span>
    <slot v-else-if="$slots.control" name="control" />
    <ArkField.Input v-else as-child :model-value="value">
      <input
      ref="input"
      v-bind="controlAttrs()"
      :type="type"
      :disabled="disabled"
      :readonly="readonly"
      :value="value"
      :aria-invalid="invalid || undefined"
      @input="update"
      @blur="updateStepButtons"
      />
    </ArkField.Input>
    <InputStepper
      v-if="as !== 'button' && type === 'number'"
      :class="`${dsPrefix}-input__number-stepper`"
      v-bind="stepper"
      :parent="{
        size: size ?? components.Input.size,
        intent: invalid ? 'danger' : success ? 'success' : warning ? 'warning'
          : selection.intent === 'accent' ? 'accent' : policy ? undefined : 'neutral',
        treatment: treatment ?? components.Input.treatment,
        prominence: level,
        radiusStrategy: radiusStrategy ?? 'system',
      }"
      :increment-label="incrementLabel"
      :decrement-label="decrementLabel"
      :disabled="disabled || readonly"
      :increment-disabled="incrementBlocked"
      :decrement-disabled="decrementBlocked"
      @step="stepNumber"
    />
    <span v-if="$slots['trailing-slot']" :class="`${dsPrefix}-input__trailing-slot`"><slot name="trailing-slot" /></span>
  </component>
</template>
<style src="../../../styles/recipes/input.scss" lang="scss" />
