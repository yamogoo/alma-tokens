<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed } from 'vue'
import Button from '../button/Button.vue'
import IconButton from '../icon-button/IconButton.vue'
import Separator from '../../layout/separator/Separator.vue'
import Menu from '../../overlays/menu/Menu.vue'
import type { MenuItem, MenuValue } from '../../overlays/menu/menu'
import { useAlmaTheme } from '../../../composables/useAlmaTheme'
import type { ButtonContract } from '../../../contracts/button'

const selectedValue = defineModel<MenuValue | null>('selectedValue', { default: null })
const props = withDefaults(defineProps<{
  label: string
  menuLabel?: string
  items: readonly MenuItem[]
  menuWidth?: string | number
  size?: ButtonContract['size']
  intent?: ButtonContract['intent']
  treatment?: ButtonContract['treatment']
  /** Shared by both actions. Defaults to the theme's Button prominence. */
  prominence?: ButtonContract['prominence']
  /** One palette step from the resting button background. */
  separatorTone?: 'darker' | 'lighter'
  radiusStrategy?: ButtonContract['radiusStrategy']
  disabled?: boolean
}>(), { size: 'md', intent: 'action', treatment: 'solid', separatorTone: 'darker', radiusStrategy: 'system' })
const emit = defineEmits<{ click: [event: MouseEvent]; select: [item: MenuItem] }>()
const { components } = useAlmaTheme()
const actionProminence = computed(() => props.prominence ?? components.value.Button.prominence)
const selected = computed(() => props.items.find(item => !item.hidden && item.value === selectedValue.value))
const menuDisabled = computed(() => props.disabled || !props.items.some(item => !item.hidden && !item.disabled))

function select(item: MenuItem) {
  selectedValue.value = item.value
  emit('select', item)
}
</script>

<template>
  <ark.div :class="`${dsPrefix}-split-button`" role="group" :aria-label="label">
    <Button
      :class="`${dsPrefix}-split-button__main`"
      :size="size"
      :intent="intent"
      :treatment="treatment"
      :prominence="actionProminence"
      :radius-strategy="radiusStrategy"
      :disabled="disabled || selected?.disabled"
      @click="emit('click', $event)"
    >
      <template v-if="$slots.icon" #leading-slot><slot name="icon" /></template>
      <slot>{{ selected?.label ?? label }}</slot>
    </Button>
    <Separator :class="`${dsPrefix}-split-button__separator`" orientation="vertical" :intent="intent" :data-tone="separatorTone" aria-hidden="true" />
    <Menu
      :items="items"
      :selected-value="selectedValue"
      :label="menuLabel ?? `Options for ${label}`"
      :size="size === 'xl' ? 'lg' : size"
      :menu-width="menuWidth"
      :disabled="menuDisabled"
      @select="select"
    >
      <template #trigger>
        <IconButton
          :class="`${dsPrefix}-split-button__trigger`"
          name="arrow-down"
          :label="menuLabel ?? `Options for ${label}`"
          :size="size"
          :intent="intent"
          :treatment="treatment"
          :prominence="actionProminence"
          :radius-strategy="radiusStrategy"
          :disabled="menuDisabled"
        />
      </template>
      <template v-if="$slots['menu-item-leading']" #item-leading="{ item }"><slot name="menu-item-leading" :item="item" /></template>
      <template v-if="$slots['menu-item']" #item="{ item }"><slot name="menu-item" :item="item" /></template>
      <template v-if="$slots['menu-item-trailing']" #item-trailing="{ item }"><slot name="menu-item-trailing" :item="item" /></template>
    </Menu>
  </ark.div>
</template>

<style src="../../../styles/recipes/splitButton.scss" lang="scss" scoped />
