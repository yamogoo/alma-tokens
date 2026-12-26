<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { ref } from 'vue'
import Dialog from '../dialog/Dialog.vue'
import Button from '../../actions/button/Button.vue'

const open = defineModel<boolean>('open', { default: false })
const cancel = ref<{ $el: HTMLElement }>()
withDefaults(defineProps<{ title: string; description?: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean; disabled?: boolean }>(), { confirmLabel: 'Continue', cancelLabel: 'Cancel' })
const emit = defineEmits<{ confirm: []; cancel: [] }>()

function close(action: 'confirm' | 'cancel') {
  open.value = false
  if (action === 'confirm') emit('confirm')
  else emit('cancel')
}
</script>

<template>
  <Dialog v-model:open="open" role="alertdialog" :title="title" :description="description" :initial-focus-el="() => cancel?.$el ?? null">
    <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
    <slot />
    <template #footer>
      <div :class="`${dsPrefix}-alert-dialog__actions`">
        <Button ref="cancel" size="md" intent="action" treatment="transparent" @click="close('cancel')">{{ cancelLabel }}</Button>
        <Button size="md" :intent="destructive ? 'danger' : 'accent'" treatment="solid" :disabled="disabled" @click="close('confirm')">{{ confirmLabel }}</Button>
      </div>
    </template>
  </Dialog>
</template>

<style src="../../../styles/recipes/alertDialog.scss" lang="scss" scoped />
