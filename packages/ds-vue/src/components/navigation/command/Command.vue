<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { createListCollection, useListbox } from '@ark-ui/vue/listbox'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, nextTick, ref, watch } from 'vue'
import Dialog from '../../overlays/dialog/Dialog.vue'
import Input from '../../forms/input/Input.vue'
import Text from '../../data-display/text/Text.vue'
import Kbd from '../../data-display/kbd/Kbd.vue'
import type { MenuItem } from '../../overlays/menu/menu'

const props = withDefaults(defineProps<{ title: string; items: readonly MenuItem[]; searchLabel?: string; emptyLabel?: string }>(), { searchLabel: 'Search commands', emptyLabel: 'No commands found' })
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ select: [command: MenuItem] }>()
const query = ref('')
const input = ref<{ input?: HTMLElement }>()
const list = ref<HTMLElement>()
const results = computed(() => {
  const search = query.value.trim().toLocaleLowerCase()
  return props.items.filter(item => !item.hidden && item.label.toLocaleLowerCase().includes(search))
})

watch(open, (value) => { if (!value) query.value = '' })

const collection = computed(() => createListCollection({
  items: results.value,
  itemToValue: item => String(item.value),
  itemToString: item => item.label,
  isItemDisabled: item => !!item.disabled,
}))
const commands = useListbox(computed(() => ({
  collection: collection.value,
  selectionMode: 'single',
  onSelect: ({ value }) => {
    const command = collection.value.find(value)
    if (command && !command.disabled) void select(command)
  },
})))
const listProps = computed(() => {
  const { 'aria-labelledby': labelledBy, onKeydown, tabindex, ...content } =
    commands.value.getContentProps() as Record<string, unknown>
  return content
})

function focusResult(event: KeyboardEvent, delta: 1 | -1) {
  const target = event.target as HTMLElement
  const current = target.dataset.value
  const items = commands.value.collection
  const next = current === undefined
    ? (delta === 1 ? items.firstValue : items.lastValue)
    : (delta === 1 ? items.getNextValue(current) : items.getPreviousValue(current))
  if (next == null) {
    commands.value.clearHighlightedValue()
    input.value?.input?.focus()
  } else {
    commands.value.highlightValue(next)
    Array.from(list.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])
      .find(button => button.dataset.value === next)?.focus()
  }
  event.preventDefault()
}

async function select(command: MenuItem) {
  open.value = false
  await nextTick()
  emit('select', command)
}
</script>

<template>
  <Dialog v-model:open="open" :title="title" :initial-focus-el="() => input?.input ?? null">
    <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
    <ark.div v-bind="commands.getRootProps()" :class="`${dsPrefix}-command`" @keydown.down="focusResult($event, 1)" @keydown.up="focusResult($event, -1)">
      <Input ref="input" v-model="query" type="search" :aria-label="searchLabel" :placeholder="searchLabel" />
      <Text v-if="!results.length" color="secondary" role="status">{{ emptyLabel }}</Text>
      <ul v-else ref="list" v-bind="listProps" tabindex="-1" :class="`${dsPrefix}-command__results`" :aria-label="title">
        <li v-for="item in results" :key="item.value">
          <ark.button v-bind="commands.getItemProps({ item })" type="button" :class="`${dsPrefix}-catalog-option`" :disabled="item.disabled" @focus="commands.highlightValue(String(item.value))">
            <slot name="item" :item="item">{{ item.label }}</slot>
            <Kbd v-if="item.metaLabel">{{ item.metaLabel }}</Kbd>
          </ark.button>
        </li>
      </ul>
    </ark.div>
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </Dialog>
</template>

<style src="../../../styles/recipes/command.scss" lang="scss" scoped />
