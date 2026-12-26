<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

const props = withDefaults(defineProps<{
  layout?: 'stack' | 'pair'
  label?: string
  native?: boolean
  busy?: boolean
  disabled?: boolean
}>(), { layout: 'stack' })
const emit = defineEmits<{ submit: [event: SubmitEvent] }>()
function submit(event: SubmitEvent) {
  if (!props.disabled && !props.busy) emit('submit', event)
}
</script>
<template>
  <form v-if="native" :class="dsPrefix + '-native-form'" :aria-label="label" :aria-busy="busy || undefined" method="post" @submit.prevent="submit">
    <fieldset :disabled="disabled || busy"><slot /></fieldset>
  </form>
  <ark.div v-else :class="dsPrefix + '-form'" :data-layout="layout" :role="label ? 'group' : undefined" :aria-label="label"><slot /></ark.div>
</template>
<style src="../../../styles/recipes/form.scss" lang="scss" scoped />
