<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, ref, watch } from 'vue'
import Button from '../../actions/button/Button.vue'
import Text from '../../data-display/text/Text.vue'
import ProgressBar from '../../feedback/progress-bar/ProgressBar.vue'
import Checkbox from '../checkbox/Checkbox.vue'
import RadioGroup from '../radio-group/RadioGroup.vue'
import Textarea from '../textarea/Textarea.vue'
import type { QuestionnaireAnswer, QuestionnaireQuestion } from './questionnaire'

const props = withDefaults(defineProps<{
  questions: readonly QuestionnaireQuestion[]
  backLabel?: string
  nextLabel?: string
  skipLabel?: string
  submitLabel?: string
  progressLabel?: string
}>(), { backLabel: 'Back', nextLabel: 'Next', skipLabel: 'Skip', submitLabel: 'Submit', progressLabel: 'Questionnaire progress' })
const answers = defineModel<Record<string, QuestionnaireAnswer>>({ default: () => ({}) })
const emit = defineEmits<{ submit: [answers: Record<string, QuestionnaireAnswer>] }>()
const index = ref(0)
const heading = ref<HTMLElement>()
const current = computed(() => props.questions[index.value])
const isLast = computed(() => index.value >= props.questions.length - 1)
const answer = computed(() => current.value && answers.value[current.value.id])
const hasAnswer = computed(() => Array.isArray(answer.value) ? answer.value.length > 0 : Boolean(answer.value?.trim()))

watch(() => props.questions.length, (length) => { index.value = Math.min(index.value, Math.max(0, length - 1)) })
watch(index, () => heading.value?.focus(), { flush: 'post' })

function update(value: QuestionnaireAnswer) {
  if (current.value) answers.value = { ...answers.value, [current.value.id]: value }
}

function toggleOption(value: string, checked: boolean) {
  const selected = Array.isArray(answer.value) ? answer.value : []
  update(checked ? [...selected, value] : selected.filter(item => item !== value))
}

function advance(skip = false) {
  if (!current.value || (!skip && !hasAnswer.value && current.value.required)) return
  if (skip) {
    const next = { ...answers.value }
    delete next[current.value.id]
    answers.value = next
  }
  if (!isLast.value) {
    index.value += 1
    return
  }
  emit('submit', answers.value)
}
</script>

<template>
  <ark.div v-if="current" :class="`${dsPrefix}-questionnaire`">
    <ProgressBar :value="index + 1" :max="questions.length" :aria-label="progressLabel" />
    <h3 ref="heading" :class="`${dsPrefix}-questionnaire__heading`" tabindex="-1"><Text variant="title-md">{{ current.label }}</Text></h3>
    <Text v-if="current.description" as="p" :class="`${dsPrefix}-questionnaire__description`" color="secondary">{{ current.description }}</Text>
    <Textarea
      v-if="current.type === 'text'" :key="current.id" :model-value="typeof answer === 'string' ? answer : ''"
      :aria-label="current.label" :required="current.required" :placeholder="current.placeholder" @update:model-value="update($event ?? '')"
    />
    <RadioGroup
      v-else-if="current.type === 'single'" :key="current.id" :model-value="typeof answer === 'string' ? answer : null"
      :label="current.label" :options="current.options" :required="current.required" @update:model-value="update($event ?? '')"
    />
    <div v-else :key="current.id" :class="`${dsPrefix}-questionnaire__options`" role="group" :aria-label="current.label">
      <label v-for="option in current.options" :key="option.value">
        <Checkbox :model-value="Array.isArray(answer) && answer.includes(option.value)" :disabled="option.disabled" @update:model-value="toggleOption(option.value, $event)" />
        <Text :disabled="option.disabled">{{ option.label }}</Text>
      </label>
    </div>
    <div :class="`${dsPrefix}-questionnaire__actions`">
      <Button v-if="index > 0" size="md" intent="action" treatment="transparent" @click="index -= 1">{{ backLabel }}</Button>
      <Button v-if="!current.required" size="md" intent="action" treatment="transparent" @click="advance(true)">{{ skipLabel }}</Button>
      <Button size="md" intent="accent" treatment="solid" :disabled="Boolean(current.required && !hasAnswer)" @click="advance()">{{ isLast ? submitLabel : nextLabel }}</Button>
    </div>
  </ark.div>
</template>

<style src="../../../styles/recipes/questionnaire.scss" lang="scss" scoped />
