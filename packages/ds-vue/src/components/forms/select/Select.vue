<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Sheet from '../../overlays/sheet/Sheet.vue'
import Popover from '../../overlays/popover/Popover.vue'
import { computed, watch, useId, inject, nextTick, ref, useAttrs, type ComponentPublicInstance } from 'vue'
import { Select, createListCollection } from '@ark-ui/vue/select'
import { Combobox } from '@ark-ui/vue/combobox'
import Icon from '../../data-display/icon/Icon.vue'
import { useOverlayNavigation } from '../../../composables/useOverlayNavigation'
import VirtualList, { type VirtualListHandle } from '../../layout/virtual-list/VirtualList.vue'
import SearchableSelectItem from './SearchableSelectItem.vue'
import MenuItem from '../../overlays/menu/MenuItem.vue'
import { fieldLabelKey } from '../../layout/field/context'
import Separator from '../../layout/separator/Separator.vue'
import { useScopedTeleport } from '../../../composables/useScopedTeleport'

const teleportTarget = useScopedTeleport()
export interface SelectOption { label: string; value: string; disabled?: boolean; hidden?: boolean; dividerBefore?: boolean }
export type SelectRadiusStrategy = RadiusStrategy | 'large'
const model = defineModel<string>({ required: true })
const { navigationInput, navigationListeners } = useOverlayNavigation()
const props = withDefaults(defineProps<{
  presentation?: 'Sheet' | 'Popover'
  items: readonly SelectOption[]
  label?: string
  disabled?: boolean
  searchable?: boolean
  /** Mount only visible results in a large searchable list. */
  virtualized?: boolean
  creatable?: boolean
  searchPlaceholder?: string
  contentClass?: string
  radiusStrategy?: SelectRadiusStrategy
}>(), { radiusStrategy: 'large' })
const emit = defineEmits<{open: []; close: []}>()
const attrs = useAttrs(), fieldLabel = inject(fieldLabelKey, undefined)
const label = computed(() => props.label ?? String(attrs['aria-label'] ?? fieldLabel?.value ?? 'Select option'))
const query = ref('')
const visible = computed(() => {
  const search = props.searchable && query.value.toLowerCase()
  return props.items.filter(item => !item.hidden && (!search || item.label.toLowerCase().includes(search)))
})
const collection = computed(() => createListCollection({items: [...props.items]}))
const filtered = computed(() => createListCollection({items: [...visible.value, ...(props.creatable && query.value.trim() && !props.items.some(i => i.value === query.value.trim()) ? [{value:query.value.trim(),label:query.value.trim()}] : [])]}))
const selected = computed(() => props.items.find(item => item.value === model.value))
const content = ref<ComponentPublicInstance>()
const list = ref<VirtualListHandle>()
const itemKey = (item: SelectOption) => item.value
async function scrollToIndex({ index }: { index: number }) {
  await nextTick()
  const item = filtered.value.items[index]
  if (item) await list.value?.scrollToKey(item.value)
}
function opened(value: boolean) {
  if (value) {
    emit('open')
  } else {
    query.value = ''
    navigationInput.value = undefined
    emit('close')
  }
}
const expanded = ref(false)
const trigger = ref<HTMLButtonElement>()
const options = ref<HTMLElement>()
const highlighted = ref('')
const listId = useId()
const choices = computed(() => filtered.value.items.filter(i => !i.disabled))
function setOpen(next: boolean) {
  if (next === expanded.value || (next && props.disabled)) return
  expanded.value = next
  if (next) highlighted.value = choices.value.find(i => i.value === model.value)?.value ?? choices.value[0]?.value ?? ''
  opened(next)
}
function commit(option: SelectOption) {
  if (!expanded.value || option.disabled || props.disabled) return
  if (model.value !== option.value) model.value = option.value
  setOpen(false)
}
function navigate(event: KeyboardEvent) {
  const rows = choices.value
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); return }
  if (!rows.length) return
  const i = rows.findIndex(item => item.value === highlighted.value)
  if (event.key === 'Enter' || (!props.searchable && event.key === ' ')) {
    event.preventDefault()
    if (rows[i]) commit(rows[i])
    return
  }
  if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return
  event.preventDefault()
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 :
    (i + (event.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length
  highlighted.value = rows[index].value
  nextTick(() => options.value?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' }))
}
watch(choices, rows => {
  if (!rows.some(item => item.value === highlighted.value)) highlighted.value = rows[0]?.value ?? ''
})
watch(() => props.disabled, disabled => { if (disabled) setOpen(false) })
watch([expanded, () => props.presentation], ([open], [wasOpen], cleanup) => {
  if (!open && !wasOpen) return
  // Ark mounts the dialog lazily and restores its old trigger on teardown.
  // Refocus the current surface after that handoff, without reopening it.
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      if (!open) trigger.value?.focus()
      else (options.value?.parentElement?.querySelector('input') ?? options.value)?.focus()
    })
  })
  cleanup(() => cancelAnimationFrame(frame))
}, { flush: 'post' })
const activeId = computed(() => {
  const index = filtered.value.items.findIndex(item => item.value === highlighted.value)
  return index < 0 ? undefined : listId + '-' + index
})
</script>
<template>
  <div v-if="presentation" :class="`${dsPrefix}-select`" :data-radius-strategy="radiusStrategy" :data-presentation="presentation">
    <component :is="presentation === 'Sheet' ? Sheet : Popover" :title="label" :open="expanded"
      v-bind="presentation === 'Sheet' ? { side: 'bottom' } : { placement: 'bottom-start' }"
      @update:open="setOpen">
      <template #trigger>
        <button ref="trigger" type="button" :class="`${dsPrefix}-select__trigger`" :disabled="disabled"
          :aria-label="label" :aria-expanded="expanded" :aria-controls="expanded ? listId : undefined"
          :data-radius-strategy="radiusStrategy" @keydown.down.prevent="setOpen(true)">
          <slot name="trigger-leading" :option="selected" />{{ selected?.label }}<Icon name="arrow-down"/>
        </button>
      </template>
      <div :class="contentClass" @keydown="navigate">
        <slot name="menu-top" />
        <input v-if="searchable" v-model="query" :placeholder="searchPlaceholder" :aria-label="label"
          role="combobox" aria-expanded="true" :aria-controls="listId" :aria-activedescendant="activeId" />
        <div :id="listId" ref="options" role="listbox" :aria-label="label" :tabindex="searchable ? -1 : 0"
          :aria-activedescendant="activeId" style="max-height:50dvh; overflow:auto">
          <template v-for="(item,index) in filtered.items" :key="item.value">
            <Separator v-if="item.dividerBefore" aria-hidden="true" />
            <div :id="listId+'-'+index" role="option" :aria-selected="item.value === model"
              :aria-disabled="!!item.disabled" :data-active="item.value === highlighted"
              :class="`${dsPrefix}-select__item`" @click="commit(item)">
              <slot name="option-leading" :option="item" />{{ item.label }}
              <slot name="option-trailing" :option="item" />
              <Icon v-if="model === item.value" name="check" />
            </div>
          </template>
        </div>
        <p v-if="!filtered.items.length">No matches</p>
      </div>
    </component>
  </div>
  <Combobox.Root v-else-if="searchable" :collection="filtered" :lazy-mount="virtualized" :unmount-on-exit="virtualized"
    :positioning="virtualized ? { sameWidth: false } : undefined" :scroll-to-index-fn="virtualized ? scrollToIndex : undefined"
    :model-value="[model]" :disabled="disabled" :class="`${dsPrefix}-select`" :data-radius-strategy="radiusStrategy" @update:model-value="model=$event[0]??model"
    @input-value-change="query = virtualized && $event.reason !== 'input-change' ? '' : $event.inputValue"
    @open-change="opened($event.open)">
    <Combobox.Label :class="`${dsPrefix}-select__label`">{{label}}</Combobox.Label>
    <Combobox.Control v-bind="navigationListeners" :class="`${dsPrefix}-select__trigger`" :data-empty="!selected || undefined" :data-radius-strategy="radiusStrategy">
      <span v-if="$slots['trigger-leading']" :class="`${dsPrefix}-select__leading`"><slot name="trigger-leading" :option="selected" /></span>
      <Combobox.Input :class="`${dsPrefix}-select__search-input`" :placeholder="searchPlaceholder" :aria-label="label"/><Combobox.Trigger :class="`${dsPrefix}-select__indicator`" :aria-label="'Show '+label"><Icon name="arrow-down"/></Combobox.Trigger>
    </Combobox.Control>
    <Teleport :to="teleportTarget">
      <Combobox.Positioner :class="`${dsPrefix}-select__positioner`">
        <Combobox.Content ref="content" :data-virtualized="virtualized || undefined"
          v-bind="navigationListeners" :class="[`${dsPrefix}-select__content ${dsPrefix}-popover-surface`, contentClass]"
           :data-navigation-input="navigationInput" data-searchable
        >
          <div v-if="$slots['menu-top']" :class="`${dsPrefix}-select__menu-top`" @keydown.stop><slot name="menu-top" /></div>
          <VirtualList v-if="virtualized" ref="list" :items="filtered.items" :item-key="itemKey"
            :estimated-size="36" :scroll-target="content?.$el ?? null" v-slot="{ item, index }">
            <SearchableSelectItem :item="item" :selected="item.value === model"
              :aria-posinset="index + 1" :aria-setsize="filtered.items.length">
              <template v-if="$slots['option-leading']" #leading><slot name="option-leading" :option="item" /></template>
              <template v-if="$slots['option-trailing']" #trailing><slot name="option-trailing" :option="item" /></template>
            </SearchableSelectItem>
          </VirtualList>
          <template v-else>
            <SearchableSelectItem v-for="item in filtered.items" :key="item.value" :item="item" :selected="item.value === model">
              <template v-if="$slots['option-leading']" #leading><slot name="option-leading" :option="item" /></template>
              <template v-if="$slots['option-trailing']" #trailing><slot name="option-trailing" :option="item" /></template>
            </SearchableSelectItem>
          </template>
          <p v-if="!filtered.items.length">No matches</p>
        </Combobox.Content>
      </Combobox.Positioner>
    </Teleport>
  </Combobox.Root>
  <Select.Root v-else :collection="collection" :model-value="[model]" :disabled="disabled" :class="`${dsPrefix}-select`" :data-radius-strategy="radiusStrategy" @update:model-value="model=$event[0]??model" @open-change="opened($event.open)">
    <Select.Label :class="`${dsPrefix}-select__label`">{{ label }}</Select.Label>
    <Select.Control><Select.Trigger v-bind="navigationListeners" :class="`${dsPrefix}-select__trigger`" :data-empty="!selected || undefined" :data-radius-strategy="radiusStrategy" :aria-label="label"><span v-if="$slots['trigger-leading']" :class="`${dsPrefix}-select__leading`"><slot name="trigger-leading" :option="selected"/></span><Select.ValueText/><Select.Indicator :class="`${dsPrefix}-select__indicator`"><Icon name="arrow-down"/></Select.Indicator></Select.Trigger></Select.Control>
    <Teleport :to="teleportTarget">
      <Select.Positioner :class="`${dsPrefix}-select__positioner`">
        <Select.Content
          v-bind="navigationListeners" :class="[`${dsPrefix}-select__content ${dsPrefix}-popover-surface`, contentClass]"
           :data-navigation-input="navigationInput"
        >
          <div v-if="$slots['menu-top']" :class="`${dsPrefix}-select__menu-top`" @keydown.stop><slot name="menu-top" /></div>
          <template v-for="item in visible" :key="item.value">
            <Separator v-if="item.dividerBefore" aria-hidden="true" />
            <Select.Item :item="item" as-child>
              <MenuItem as="div" :class="`${dsPrefix}-select__item`" :selected="item.value === model">
                <template v-if="$slots['option-leading']" #leading>
                  <span :class="`${dsPrefix}-select__leading`"><slot name="option-leading" :option="item" /></span>
                </template>
                <Select.ItemText>{{ item.label }}</Select.ItemText>
                <template v-if="$slots['option-trailing'] || item.value === model" #trailing>
                  <slot name="option-trailing" :option="item" />
                  <Select.ItemIndicator v-if="item.value === model" :class="`${dsPrefix}-select__indicator`"><Icon name="check" /></Select.ItemIndicator>
                </template>
              </MenuItem>
            </Select.Item>
          </template>
        </Select.Content>
      </Select.Positioner>
    </Teleport>
    <Select.HiddenSelect/>
  </Select.Root>
</template>
<style src="../../../styles/recipes/select.scss" lang="scss" />
