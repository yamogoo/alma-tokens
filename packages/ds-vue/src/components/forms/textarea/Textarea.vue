<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { Field as ArkField } from '@ark-ui/vue/field'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import type { InputTreatment } from '../input/Input.vue'
const value = defineModel<string>()
withDefaults(defineProps<{ treatment?: InputTreatment; size?: 'md' | 'lg'; radiusStrategy?: RadiusStrategy; invalid?: boolean }>(), { treatment: 'transparent', size: 'md' })
</script>

<template>
  <ArkField.Textarea v-model="value" :class="`${dsPrefix}-native-field ${dsPrefix}-textarea`" :data-treatment="treatment" :data-size="size" :data-radius-strategy="radiusStrategy" :aria-invalid="invalid || undefined" />
</template>

<style src="../../../styles/recipes/textarea.scss" lang="scss" scoped />
