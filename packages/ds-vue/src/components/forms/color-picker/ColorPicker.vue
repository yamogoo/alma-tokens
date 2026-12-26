<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, ref, useId, watch } from 'vue'
import { Popover } from '@ark-ui/vue/popover'
import { focusOverlayTrigger } from '../../../composables/useOverlayNavigation'
import Button from '../../actions/button/Button.vue'
import IconButton from '../../actions/icon-button/IconButton.vue'
import Icon from '../../data-display/icon/Icon.vue'
import Swatch from '../../data-display/swatch/Swatch.vue'
import Text from '../../data-display/text/Text.vue'
import Input from '../input/Input.vue'
import NumberInput from '../number-input/NumberInput.vue'
import OpacityInput from '../opacity-input/OpacityInput.vue'
import Select from '../select/Select.vue'
import SegmentedControl from '../segmented-control/SegmentedControl.vue'
import ColorPickerSlider from './ColorPickerSlider.vue'
import ColorSurfaceHls from './ColorSurfaceHls.vue'
import ColorSurfaceHlsWheel from './ColorSurfaceHlsWheel.vue'
import ColorSurfaceRgb from './ColorSurfaceRgb.vue'
import type { ColorPickerProps, RgbChannel } from './ColorPicker'
import { clampRgb, hexToRgb, hsvToRgb, hlsToRgb, normalizeAlpha, normalizeHex, rgbToHex, rgbToHls, rgbToHsv, type Hls, type Rgb } from '../../../utils/color'
import { useScopedTeleport } from '../../../composables/useScopedTeleport'

const teleportTarget = useScopedTeleport()

const props = withDefaults(defineProps<ColorPickerProps>(), {
  alpha: 1, size: 'md', disabled: false, showAlpha: true, defaultHex: '#2d00c8',
  triggerMode: 'full', variant: 'default', colorMode: 'hex', pickerView: 'hls',
  popoverPlacement: 'bottom-right', orientation: 'vertical',
})
const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:alpha': [value: number]
  change: [value: string]
  changeEnd: []
}>()
const open = ref(false)
const fieldId = useId()
const titleId = `${fieldId}-title`
const mode = ref(props.colorMode)
const view = ref(props.pickerView)
const rgb = ref<Rgb>(hexToRgb(props.modelValue) ?? hexToRgb(props.defaultHex) ?? { r: 45, g: 0, b: 200 })
const hsv = ref(rgbToHsv(rgb.value))
const hue = computed(() => hsv.value.h)
const alpha = ref(normalizeAlpha(props.alpha))
const hex = computed(() => rgbToHex(rgb.value))
const draft = ref(hex.value.toUpperCase())
const invalid = computed(() => normalizeHex(draft.value) === null)
const hls = computed(() => ({ ...rgbToHls(rgb.value), h: hue.value }))
const hueColor = computed(() => rgbToHex(hsvToRgb({ h: hue.value, s: 100, v: 100 })))
watch(() => props.modelValue, (value) => {
  const next = hexToRgb(value)
  if (next && syncFromRgb(next)) draft.value = hex.value.toUpperCase()
})
watch(() => props.alpha, value => { alpha.value = normalizeAlpha(value) })
watch(() => props.colorMode, value => { mode.value = value })
watch(() => props.pickerView, value => { view.value = value })
watch(() => props.disabled, value => { if (value) open.value = false })

function syncFromRgb(next: Rgb, selectedHue?: number) {
  // A v-model echo carries the same rounded color and no new picker coordinates.
  if (selectedHue === undefined && rgbToHex(next) === hex.value) return false
  const converted = rgbToHsv(next)
  hsv.value = { ...converted, h: selectedHue ?? (converted.s > 0 ? converted.h : hue.value) }
  rgb.value = next
  return true
}

function publishColor() {
  draft.value = hex.value.toUpperCase()
  emit('update:modelValue', hex.value)
  emit('change', hex.value)
}

function updateRgb(value: Rgb, selectedHue?: number) {
  if (props.disabled) return
  syncFromRgb({ r: clampRgb(value.r), g: clampRgb(value.g), b: clampRgb(value.b) }, selectedHue)
  publishColor()
}
function updateHex(value: string) {
  draft.value = value
  // Do not expand the three-digit intermediate value while entering six digits.
  if (/^#?[\da-f]{6}$/i.test(value.trim())) {
    const next = hexToRgb(value)
    if (next) updateRgb(next)
  }
}
function commitHex() {
  const next = hexToRgb(draft.value)
  if (next) updateRgb(next)
  draft.value = hex.value.toUpperCase()
  emit('changeEnd')
}
function updateChannel(channel: RgbChannel, value: number | '') {
  if (value !== '') updateRgb({ ...rgb.value, [channel]: value })
}
function updateHsv(value: { hue?: number; saturation?: number; lightness?: number }) {
  if (props.disabled) return
  hsv.value = {
    h: value.hue ?? hue.value,
    s: value.saturation ?? hsv.value.s,
    v: value.lightness ?? hsv.value.v,
  }
  rgb.value = hsvToRgb(hsv.value)
  publishColor()
}
function updateHls(value: Hls) {
  updateRgb(hlsToRgb(value), value.h)
}
function updateAlpha(value: number) {
  if (props.disabled) return
  alpha.value = normalizeAlpha(value)
  emit('update:alpha', alpha.value)
}
defineExpose({ open: () => { if (!props.disabled) open.value = true }, close: () => { open.value = false } })
</script>

<template>
  <!-- Ark owns Escape, outside dismissal, collision positioning and return focus. -->
  <Popover.Root v-model:open="open" :ids="{ title: titleId }" :positioning="{ placement: popoverPlacement === 'top-right' ? 'top-end' : 'bottom-end', gutter: 8 }" :auto-focus="false" lazy-mount unmount-on-exit restore-focus>
    <Popover.Trigger as-child @click="focusOverlayTrigger">
      <Button
        :class="[`${dsPrefix}-color-picker__trigger`, { [`${dsPrefix}-color-picker__trigger--swatch`]: triggerMode === 'swatch' }]"

        intent="action"
        treatment="subtle"
        :size="size"
        :radius-strategy="radiusStrategy"
        :disabled="disabled"
        :aria-label="swatchAriaLabel ?? `Select color ${hex.toUpperCase()}`"
      >
        <Swatch :hex="hex" :alpha="alpha" :size="size" aria-hidden="true" />
        <template v-if="triggerMode === 'full'">
          <span :class="`${dsPrefix}-color-picker__trigger-hex`">{{ hex.toUpperCase() }}</span>
          <Icon name="arrow-down" />
        </template>
      </Button>
    </Popover.Trigger>
    <Teleport :to="teleportTarget">
      <Popover.Positioner :class="`${dsPrefix}-color-picker__positioner`">
        <Popover.Content :class="`${dsPrefix}-color-picker`" :aria-labelledby="titleId" :data-trigger="triggerMode" :data-orientation="orientation" :data-size="size">
          <header :class="`${dsPrefix}-color-picker__header`">
            <Popover.Title :class="`${dsPrefix}-sr-only`">Color picker</Popover.Title>
            <Select
              v-model="view"
              label="Color surface"
              radius-strategy="system"
              :content-class="`${dsPrefix}-color-picker__surface-menu`"
              :items="[
                { value: 'hls', label: 'HLS' },
                { value: 'hls-wheel', label: 'HLS wheel', hidden: true, disabled: true },
                { value: 'rgb', label: 'RGB surface' },
              ]"
            />
            <Popover.CloseTrigger as-child><IconButton name="close" label="Close color picker" size="sm" /></Popover.CloseTrigger>
          </header>
          <div :class="`${dsPrefix}-color-picker__body`">
            <div :class="`${dsPrefix}-color-picker__surface`">
              <ColorSurfaceHlsWheel v-if="view === 'hls-wheel'" :hue="hue" :saturation="hsv.s" :lightness="hsv.v" @change="updateHsv" @change-end="emit('changeEnd')" />
              <ColorSurfaceRgb v-else-if="view === 'rgb'" :hue="hue" :saturation="hls.s" :lightness="hls.l" @change="updateHls" @change-end="emit('changeEnd')" />
              <ColorSurfaceHls v-else :hue="hue" :saturation="hsv.s" :lightness="hsv.v" @change="updateHsv" @change-end="emit('changeEnd')" />
            </div>
            <div :class="`${dsPrefix}-color-picker__controls`">
              <ColorPickerSlider :model-value="hue / 360" label="Hue" :track-style="{background:'linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)'}" @update:model-value="updateHsv({hue:$event*360})" @change-end="emit('changeEnd')" />
              <template v-if="variant === 'advanced'">
                <ColorPickerSlider :model-value="hsv.s / 100" label="Saturation" :track-style="{background:`linear-gradient(to right,#888,${hueColor})`}" @update:model-value="updateHsv({saturation:$event*100})" @change-end="emit('changeEnd')" />
                <ColorPickerSlider :model-value="hsv.v / 100" label="Brightness" :track-style="{background:`linear-gradient(to right,#000,${hueColor})`}" @update:model-value="updateHsv({lightness:$event*100})" @change-end="emit('changeEnd')" />
              </template>
              <ColorPickerSlider v-if="showAlpha" v-model="alpha" label="Opacity" :track-style="{background:`linear-gradient(to right,transparent,${hex})`}" @update:model-value="updateAlpha" @change-end="emit('changeEnd')" />
              <SegmentedControl v-model="mode" label="Color format" size="md" radius-strategy="system" :items="[{value:'hex',label:'HEX'},{value:'rgb',label:'RGB'}]" />
              <Input v-if="mode === 'hex'" :model-value="draft" treatment="solid" aria-label="Hex color" :invalid="invalid" spellcheck="false" @update:model-value="updateHex" @blur="commitHex" @keydown.enter="commitHex" />
              <div v-else :class="`${dsPrefix}-color-picker__channels`">
                <NumberInput
                  v-for="channel in (['r', 'g', 'b'] as const)"
                  :id="`${fieldId}-${channel}`"
                  :key="channel"
                  :model-value="rgb[channel]"
                  treatment="solid"
                  :aria-label="({ r: 'Red', g: 'Green', b: 'Blue' })[channel]"
                  :min="0"
                  :max="255"
                  @update:model-value="updateChannel(channel, $event)"
                  @change="emit('changeEnd')"
                >
                  <template #leading-slot>
                    <Text as="label" variant="caption-md" disabled :for="`${fieldId}-${channel}`">{{ channel.toUpperCase() }}</Text>
                  </template>
                </NumberInput>
              </div>
              <div v-if="showAlpha" :class="`${dsPrefix}-color-picker__alpha`">
                <label :for="`${fieldId}-opacity`">Opacity %</label>
                <OpacityInput :id="`${fieldId}-opacity`" :model-value="alpha" treatment="solid" @update:model-value="updateAlpha" @change="emit('changeEnd')" />
              </div>
            </div>
          </div>
        </Popover.Content>
      </Popover.Positioner>
    </Teleport>
  </Popover.Root>
</template>
<style src="../../../styles/recipes/colorPicker.scss" lang="scss" />
