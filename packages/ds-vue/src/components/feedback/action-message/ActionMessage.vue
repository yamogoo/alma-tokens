<script setup lang="ts">
import { useToastContext } from '@ark-ui/vue/toast'
import { Presence } from '@ark-ui/vue/presence'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, ref, watch } from 'vue'
import IconButton from '../../actions/icon-button/IconButton.vue'
import Text from '../../data-display/text/Text.vue'
import { useDismissTimer } from '../../../composables/useDismissTimer'
import type { ActionMessageOptions, MessageDismissReason } from './actionMessage'

const open = defineModel<boolean>({ default: true })
const props = withDefaults(defineProps<ActionMessageOptions>(), {
  intent: 'neutral',
  size: 'md',
  closable: true,
  duration: 0,
  closeLabel: 'Dismiss message',
})
const emit = defineEmits<{ close: [reason: MessageDismissReason] }>()
const toast = useToastContext()
const toastProps = computed(() => {
  if (!toast) return {}
  // The Alma provider retains its grid geometry and the message copy owns
  // its announcement role. The Ark machine still owns toast interaction.
  const { style, role, 'aria-atomic': atomic, tabIndex, tabindex, ...root } =
    toast.value.getRootProps() as Record<string, unknown>
  return root
})
const hovered = ref(false)
const focused = ref(false)
watch([hovered, focused], ([isHovered, isFocused]) => {
  if (isHovered || isFocused) toast?.value.pause()
  else toast?.value.resume()
})
watch(open, isOpen => {
  if (isOpen) return
  hovered.value = false
  focused.value = false
})

function close(reason: MessageDismissReason) {
  if (!open.value) return
  open.value = false
  emit('close', reason)
}

useDismissTimer(() => open.value && !toast, () => props.duration, () => close('timeout'), () => hovered.value || focused.value)

function onFocusOut(event: FocusEvent) {
  focused.value = event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget)
}
</script>

<template>
  <Presence
    v-if="open" :present="open" v-bind="toastProps"
    :class="`${dsPrefix}-action-message`"
    :data-size="size"
    :data-intent="intent"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="onFocusOut"
  >
    <span v-if="$slots.icon" :class="`${dsPrefix}-action-message__icon`" aria-hidden="true"><slot name="icon" /></span>
    <div :class="`${dsPrefix}-action-message__copy`" :role="intent === 'danger' ? 'alert' : 'status'">
      <Text v-if="title" as="strong" variant="label-md">{{ title }}</Text>
      <Text v-if="$slots.default || label || description" as="span" variant="body-sm">
        <slot>{{ description ?? label }}</slot>
      </Text>
    </div>
    <div v-if="$slots.actions || closable" :class="`${dsPrefix}-action-message__actions`">
      <slot name="actions" />
      <IconButton v-if="closable" name="close-small" :size="size" :label="closeLabel" @click="close('manual')" />
    </div>
  </Presence>
</template>

<style src="../../../styles/recipes/actionMessage.scss" lang="scss" scoped />
