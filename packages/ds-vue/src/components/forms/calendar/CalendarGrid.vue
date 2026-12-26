<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { DatePicker } from '@ark-ui/vue/date-picker'
import IconButton from '../../actions/icon-button/IconButton.vue'
import Text from '../../data-display/text/Text.vue'
import ArrowBackIcon from '../../../icons/glyphs/ArrowBackIcon.vue'

withDefaults(defineProps<{ previousLabel?: string; nextLabel?: string }>(), { previousLabel: 'Previous month', nextLabel: 'Next month' })
</script>

<template>
  <DatePicker.Context v-slot="api">
    <DatePicker.View view="day" :class="`${dsPrefix}-calendar`">
      <DatePicker.ViewControl :class="`${dsPrefix}-calendar__heading`">
        <DatePicker.PrevTrigger as-child><IconButton size="sm" :label="previousLabel"><ArrowBackIcon aria-hidden="true" /></IconButton></DatePicker.PrevTrigger>
        <Text variant="label-md" role="status">{{ api.visibleRangeText.formatted }}</Text>
        <DatePicker.NextTrigger as-child><IconButton size="sm" name="arrow-right" :label="nextLabel" /></DatePicker.NextTrigger>
      </DatePicker.ViewControl>
      <DatePicker.Table>
        <DatePicker.TableHead>
          <DatePicker.TableRow>
            <DatePicker.TableHeader v-for="day in api.weekDays" :key="day.long" :aria-label="day.long">{{ day.short }}</DatePicker.TableHeader>
          </DatePicker.TableRow>
        </DatePicker.TableHead>
        <DatePicker.TableBody>
          <DatePicker.TableRow v-for="week in api.weeks" :key="week[0].toString()">
            <DatePicker.TableCell v-for="day in week" :key="day.toString()" :value="day">
              <DatePicker.TableCellTrigger :class="`${dsPrefix}-calendar__day`">{{ day.day }}</DatePicker.TableCellTrigger>
            </DatePicker.TableCell>
          </DatePicker.TableRow>
        </DatePicker.TableBody>
      </DatePicker.Table>
    </DatePicker.View>
  </DatePicker.Context>
</template>

<style src="../../../styles/recipes/calendarGrid.scss" lang="scss" scoped />
