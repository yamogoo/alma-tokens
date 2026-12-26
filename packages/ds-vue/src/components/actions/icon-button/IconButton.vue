<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { computed, getCurrentInstance, type Component } from 'vue'

import type { IconName } from '../../../icons'
import Button from '../button/Button.vue'
import Icon from '../../data-display/icon/Icon.vue'
import type { ButtonContract } from '../../../contracts/button'

import { useAlmaTheme } from '../../../composables/useAlmaTheme'
import type { IconButtonSize } from '../../../contracts/visual'
export type { IconButtonSize } from '../../../contracts/visual'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<Omit<ButtonContract, 'size' | 'insetInlineStart' | 'insetInlineEnd'> & {
  size?: IconButtonSize
  name?: IconName
  icon?: Component
  label: string
}>(), { pressed: false })
const { components, theme } = useAlmaTheme()
// Supply every visual axis so the implementation Button cannot pick up
// unrelated Button defaults from this or an outer provider.
const visual = computed(() => {
  const defaults = components.value.IconButton
  return {
    size: props.size ?? defaults.size,
    intent: props.intent ?? defaults.intent,
    treatment: props.treatment ?? props.variant ?? defaults.treatment,
    prominence: props.prominence ?? (theme.value.overrides.controlSurface ? undefined : defaults.prominence),
    radiusStrategy: props.radiusStrategy ?? defaults.radiusStrategy,
  }
})
const instance = getCurrentInstance()
</script>
<template>
  <Button
    material="none"
    v-bind="$attrs"
    :class="`${dsPrefix}-icon-button`"
    :data-icon-button-size="visual.size"
    :intent="$attrs['data-button-binding'] === 'trigger' ? intent : visual.intent"
    :treatment="visual.treatment"
    :prominence="visual.prominence"
    :radius-strategy="visual.radiusStrategy"
    :state="state"
    :size="visual.size === 'xs' ? 'sm' : visual.size"
    :type="type"
    :aria-label="label"
    :disabled="disabled"
    :pressed="instance?.vnode.props?.pressed != null ? pressed : undefined"
  >
    <slot><Icon v-if="icon || name" :icon="icon" :name="name" :class="`${dsPrefix}-icon-button__glyph`" /></slot>
  </Button>
</template>

<style src="../../../styles/recipes/iconButton.scss" lang="scss" />
