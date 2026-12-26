<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import IconButton from '../../actions/icon-button/IconButton.vue'
import UndoIcon from '../../../icons/glyphs/UndoIcon.vue'
import RedoIcon from '../../../icons/glyphs/RedoIcon.vue'

withDefaults(defineProps<{
  canUndo?: boolean
  canRedo?: boolean
  undoAriaLabel?: string
  redoAriaLabel?: string
  label?: string
  size?: 'sm' | 'md' | 'lg'
}>(), { undoAriaLabel: 'Undo', redoAriaLabel: 'Redo', label: 'History actions', size: 'md' })
defineEmits<{ undo: []; redo: [] }>()
</script>

<template>
  <ark.div :class="`${dsPrefix}-history-panel`" role="group" :aria-label="label" :data-size="size">
    <IconButton :size="size" :label="undoAriaLabel" :disabled="!canUndo" @click="$emit('undo')"><UndoIcon aria-hidden="true" /></IconButton>
    <IconButton :size="size" :label="redoAriaLabel" :disabled="!canRedo" @click="$emit('redo')"><RedoIcon aria-hidden="true" /></IconButton>
  </ark.div>
</template>

<style src="../../../styles/recipes/historyPanel.scss" lang="scss" scoped />
