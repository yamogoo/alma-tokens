<script setup lang="ts">
import { useControlBinding } from '../../../composables/useControlBinding'
import type { RadiusStrategy } from '../../../contracts/control'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, useId } from 'vue'
import { DatePicker } from '@ark-ui/vue/date-picker'
import Button from '../../actions/button/Button.vue'
import CalendarGrid from '../calendar/CalendarGrid.vue'
import { parseCalendarDate, parseCalendarDates, type CalendarSelection } from '../calendar/calendarDates'
const props = withDefaults(defineProps<{ label: string; radiusStrategy?: RadiusStrategy; locale?: string; min?: string; max?: string; selection?: CalendarSelection; disabled?: boolean; previousLabel?: string; nextLabel?: string }>(), { selection: 'single' })
const model = defineModel<string[]>({ default: () => [] })
const open = defineModel<boolean>('open', { default: false })
const dates = computed(() => parseCalendarDates(model.value))
const valueId = useId()
const triggerBinding = useControlBinding()
</script>

<template>
  <DatePicker.Root
    v-model:open="open" :model-value="dates" :min="parseCalendarDate(props.min)" :max="parseCalendarDate(props.max)" :locale="locale"
    :translations="{ trigger: () => label }" :selection-mode="selection" :disabled="disabled"
    :positioning="{ placement: 'bottom-start' }" lazy-mount unmount-on-exit
    @value-change="model = $event.value.map(date => date.toString())"
  >
    <DatePicker.Control>
      <DatePicker.Trigger as-child>
        <Button size="md" :radius-strategy="radiusStrategy" v-bind="triggerBinding" treatment="solid" :class="dsPrefix + '-date-trigger'" :data-empty="!dates.length || undefined" :aria-describedby="dates.length ? valueId : undefined">
          <DatePicker.ValueText :id="valueId" :placeholder="label" :separator="selection === 'range' ? ' – ' : ', '" />
        </Button>
      </DatePicker.Trigger>
    </DatePicker.Control>
    <DatePicker.Positioner :class="`${dsPrefix}-catalog-positioner`">
      <DatePicker.Content :class="`${dsPrefix}-floating-panel`">
        <CalendarGrid :previous-label="previousLabel" :next-label="nextLabel" />
      </DatePicker.Content>
    </DatePicker.Positioner>
  </DatePicker.Root>
</template>
