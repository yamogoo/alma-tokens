<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, reactive, ref, watch } from 'vue'
import { createToaster, Toaster, type ToastPlacement } from '@ark-ui/vue/toast'
import Button from '../../actions/button/Button.vue'
import ActionMessage from './ActionMessage.vue'
import type { ActionMessageItem, MessageDismissReason } from './actionMessage'
import { useScopedTeleport } from '../../../composables/useScopedTeleport'

const teleportTarget = useScopedTeleport()

const props = withDefaults(defineProps<{
  messages?: readonly ActionMessageItem[]
  placement?: 'top' | 'bottom'
  align?: 'start' | 'center' | 'end'
  offset?: number
}>(), { messages: () => [], placement: 'bottom', align: 'end' })
const emit = defineEmits<{
  dismiss: [payload: { id: ActionMessageItem['id']; reason: MessageDismissReason }]
  action: [payload: { id: ActionMessageItem['id']; actionId: string }]
}>()
const dismissed = ref(new Set<ActionMessageItem['id']>())
const placement = computed<ToastPlacement>(() =>
  props.align === 'center' ? props.placement : `${props.placement}-${props.align}`,
)
const toaster = reactive(createToaster({
  placement: placement.value,
  max: Infinity,
  offsets: 'var(--message-offset)',
  removeDelay: 0,
}))
const messageId = (id: ActionMessageItem['id']) => `${typeof id}:${id}`
const messagesById = computed(() => new Map(props.messages.map(message => [messageId(message.id), message])))
const activeIds = new Set<string>()
function messageOptions(id: string) {
  const { id: messageId, actions, ...options } = messagesById.value.get(id)!
  return options
}

function dismiss(id: ActionMessageItem['id'], reason: MessageDismissReason) {
  if (dismissed.value.has(id)) return
  dismissed.value.add(id)
  const key = messageId(id)
  activeIds.delete(key)
  toaster.remove(key)
  emit('dismiss', { id, reason })
}

watch(placement, value => { toaster.attrs.placement = value })
watch(() => props.messages, messages => {
  const present = new Set(messages.map(message => message.id))
  for (const id of dismissed.value) if (!present.has(id)) dismissed.value.delete(id)
  const visible = messages.filter(message => !dismissed.value.has(message.id))
  const keys = new Set(visible.map(message => messageId(message.id)))
  for (const key of activeIds) {
    if (!keys.has(key)) {
      activeIds.delete(key)
      toaster.remove(key)
    }
  }
  // Ark inserts new messages first. Reverse the initial iteration to
  // preserve the authored message order.
  for (const message of [...visible].reverse()) {
    const id = messageId(message.id)
    toaster.create({
      id,
      type: message.intent === 'danger' ? 'error' : message.intent ?? 'info',
      duration: Number.isFinite(message.duration) && message.duration! > 0 ? message.duration : Infinity,
      closable: message.closable ?? true,
      onStatusChange: ({ status, src }) => {
        if (status === 'dismissing') dismiss(message.id, src === 'timer' ? 'timeout' : 'manual')
      },
    })
    activeIds.add(id)
  }
}, { immediate: true, deep: true })
</script>

<template>
  <slot />
  <Teleport :to="teleportTarget">
    <Toaster
      :toaster="toaster"
      :class="`${dsPrefix}-action-message-provider`"
      :data-placement="props.placement"
      :data-align="align"
      :style="{
        '--message-offset': offset === undefined ? undefined : `${Math.max(0, offset)}px`,
        display: 'grid',
        insetInline: 'var(--message-offset)',
        pointerEvents: 'none',
      }"
      v-slot="toast"
    >
      <ActionMessage
        v-if="toast.id && messagesById.has(toast.id)"
        v-bind="messageOptions(toast.id)"
        :style="{ order: props.messages.indexOf(messagesById.get(toast.id)!) }"
        @close="dismiss(messagesById.get(toast.id!)!.id, $event)"
      >
        <template v-if="messagesById.get(toast.id)?.actions?.length" #actions>
          <Button
            v-for="action in messagesById.get(toast.id)?.actions"
            :key="action.id"
            size="sm"
            intent="action"
            treatment="transparent"
            :disabled="action.disabled"
            @click="emit('action', { id: messagesById.get(toast.id!)!.id, actionId: action.id })"
          >{{ action.label }}</Button>
        </template>
      </ActionMessage>
    </Toaster>
  </Teleport>
</template>

<style src="../../../styles/recipes/actionMessageProvider.scss" lang="scss" scoped />
