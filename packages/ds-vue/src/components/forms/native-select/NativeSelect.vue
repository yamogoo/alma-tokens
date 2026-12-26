<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { ark } from '@ark-ui/vue/factory'
import { Field as ArkField } from '@ark-ui/vue/field'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Icon from '../../data-display/icon/Icon.vue'
import type { InputTreatment } from '../input/Input.vue'

defineOptions({ inheritAttrs: false })
const value = defineModel<string>()
withDefaults(defineProps<{ treatment?: InputTreatment; size?: 'md' | 'lg'; radiusStrategy?: RadiusStrategy; invalid?: boolean }>(), { treatment: 'transparent', size: 'md' })
</script>

<template>
  <ark.div :class="`${dsPrefix}-native-select`">
    <ArkField.Select v-bind="$attrs" v-model="value" :class="`${dsPrefix}-native-field`" :data-treatment="treatment" :data-size="size" :data-radius-strategy="radiusStrategy" :aria-invalid="invalid || undefined"><slot /></ArkField.Select>
    <Icon name="arrow-down" :class="`${dsPrefix}-native-select__indicator`" aria-hidden="true" />
  </ark.div>
</template>

<style src="../../../styles/recipes/nativeSelect.scss" lang="scss" scoped />
