<script setup lang="ts">
import { useControlBinding } from '../../../composables/useControlBinding'
import type { RadiusStrategy } from '../../../contracts/control'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { Menu as ArkMenu } from '@ark-ui/vue/menu'
import { computed, nextTick, useId } from 'vue'
import { useOverlayNavigation } from '../../../composables/useOverlayNavigation'
import Button from '../../actions/button/Button.vue'
import Separator from '../../layout/separator/Separator.vue'
import MenuItem from './MenuItem.vue'
import type { MenuItem as MenuItemData, MenuValue } from './menu'
import { useScopedTeleport } from '../../../composables/useScopedTeleport'

const teleportTarget = useScopedTeleport()

const open = defineModel<boolean>('open', { default: false })
const { navigationInput, navigationListeners } = useOverlayNavigation()
const props = withDefaults(defineProps<{
  items: readonly MenuItemData[]
  label?: string
  size?: 'sm' | 'md' | 'lg'
  radiusStrategy?: RadiusStrategy
  align?: 'start' | 'end'
  closeOnSelect?: boolean
  anchorElement?: HTMLElement | null
  selectedValue?: MenuValue | null
  menuWidth?: number | string
  disabled?: boolean
  context?: boolean
}>(), { label: 'Open menu', size: 'md', align: 'end', closeOnSelect: true })

const emit = defineEmits<{ select: [item: MenuItemData]; close: [] }>()
const id = useId()
const ids = { trigger: `${id}-trigger`, contextTrigger: `${id}-context-trigger`, content: `${id}-content` }
const items = computed(() => props.items.filter(item => !item.hidden))
const positioning = computed(() => ({
  placement: props.align === 'start' ? 'bottom-start' as const : 'bottom-end' as const,
  getAnchorRect: props.anchorElement ? () => props.anchorElement?.getBoundingClientRect() ?? null : undefined,
}))
const width = computed(() => typeof props.menuWidth === 'number' ? `${props.menuWidth}px` : props.menuWidth)
let restoreSelectionFocus = false
const groups = computed(() => {
  const sections: { title?: string; items: MenuItemData[] }[] = []
  for (const item of items.value) {
    if (!sections.length || item.groupTitle) sections.push({ title: item.groupTitle, items: [] })
    sections.at(-1)?.items.push(item)
  }
  return sections
})

function select(value: string) {
  const item = items.value.find(candidate => String(candidate.value) === value)
  if (!item || item.disabled) return
  restoreSelectionFocus = props.closeOnSelect
  emit('select', item)
}

async function openChanged(isOpen: boolean) {
  const restoreFocus = !isOpen && restoreSelectionFocus
  restoreSelectionFocus = false
  if (isOpen) return
  navigationInput.value = undefined
  emit('close')
  if (!restoreFocus) return
  await nextTick()
  // Ark and the teleported content finish their own focus updates on close.
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  if (open.value) return
  const active = document.activeElement
  // Preserve focus set by a selected action, such as an action that opens a dialog.
  if (active === document.body || document.getElementById(ids.content)?.contains(active)) {
    const trigger = document.getElementById(props.context ? ids.contextTrigger : ids.trigger) ?? props.anchorElement
    trigger?.focus({ preventScroll: true })
  }
}

function openContextFromKeyboard(event: KeyboardEvent) {
  if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
  event.preventDefault()
  const target = event.currentTarget as HTMLElement
  const { left, bottom } = target.getBoundingClientRect()
  target.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, clientX: left, clientY: bottom,
  }))
}
const triggerBinding = useControlBinding()
</script>

<template>
  <ArkMenu.Root
    v-model:open="open"
    :ids="ids"
    :aria-label="label"
    :positioning="positioning"
    :close-on-select="closeOnSelect"
    lazy-mount
    unmount-on-exit
    loop-focus
    @select="select($event.value)"
    @open-change="openChanged($event.open)"
  >
    <slot v-if="context && disabled" name="trigger" />
    <ArkMenu.ContextTrigger
      v-else-if="context" v-bind="navigationListeners" as-child aria-haspopup="menu" :aria-expanded="open" :aria-controls="ids.content"
      @keydown="openContextFromKeyboard"
    >
      <slot name="trigger" />
    </ArkMenu.ContextTrigger>
    <ArkMenu.Trigger v-else-if="!anchorElement || $slots.trigger" v-bind="navigationListeners" as-child>
      <slot name="trigger"><Button :size="size" :radius-strategy="radiusStrategy" v-bind="triggerBinding" treatment="solid" :disabled="disabled">{{ label }}</Button></slot>
    </ArkMenu.Trigger>
    <Teleport :to="teleportTarget">
      <ArkMenu.Positioner :class="`${dsPrefix}-menu__positioner`">
        <ArkMenu.Content
          v-bind="navigationListeners"
          :class="`${dsPrefix}-menu ${dsPrefix}-popover-surface`" :data-size="size" :data-popover-size="size"
          :data-navigation-input="navigationInput" :style="{ inlineSize: width }"
        >
          <ArkMenu.ItemGroup v-for="(group, index) in groups" :key="index">
            <ArkMenu.ItemGroupLabel v-if="group.title" :class="`${dsPrefix}-menu__group-label`">{{ group.title }}</ArkMenu.ItemGroupLabel>
            <template v-for="item in group.items" :key="item.value">
              <ArkMenu.Separator v-if="item.dividerBefore" as-child>
                <Separator :class="`${dsPrefix}-menu__separator`" />
              </ArkMenu.Separator>
              <ArkMenu.Item
                as-child
                :value="String(item.value)"
                :value-text="item.label"
                :disabled="item.disabled || disabled"
                :aria-current="item.value === selectedValue ? 'true' : undefined"
              >
                <MenuItem
                  as="div" :class="`${dsPrefix}-menu__item`" :label="item.label" :meta-label="item.metaLabel"
                  :selected="item.value === selectedValue" :active="item.value === selectedValue"
                >
                  <template v-if="$slots['item-leading']" #leading><slot name="item-leading" :item="item" /></template>
                  <template v-if="$slots.item" #default><slot name="item" :item="item" /></template>
                  <template v-if="$slots['item-trailing']" #trailing><slot name="item-trailing" :item="item" /></template>
                </MenuItem>
              </ArkMenu.Item>
            </template>
          </ArkMenu.ItemGroup>
        </ArkMenu.Content>
      </ArkMenu.Positioner>
    </Teleport>
  </ArkMenu.Root>
</template>

<style scoped lang="scss">
@use "../../../../../tokens/scss/prefix" as *;

.#{$prefix}-menu {
  max-block-size: min(var(--available-height, 60vh), 60vh);
  min-inline-size: var(--reference-width, max-content);
}
.#{$prefix}-menu__positioner {
  z-index: var(--#{$prefix}-zindex-floating);
}
.#{$prefix}-menu__group-label {
  padding: var(--#{$prefix}-sizing-spacing-5) var(--#{$prefix}-sizing-archetype-control-md-paddinginline);
  color: var(--#{$prefix}-color-text-secondary-fg);
  font-size: var(--#{$prefix}-typography-caption-md-fontsize);
}
.#{$prefix}-menu__separator {
  background: var(--#{$prefix}-color-separator-strong-border);
}
</style>
