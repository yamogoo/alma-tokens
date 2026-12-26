<script setup lang="ts" generic="Row extends object">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, ref, watch } from 'vue'
import Table from './Table.vue'
import Button from '../../actions/button/Button.vue'
import Input from '../../forms/input/Input.vue'
import Pagination from '../../navigation/pagination/Pagination.vue'
import type { DataTableColumn } from './dataTable'

const props = withDefaults(defineProps<{
  label: string
  rows: readonly Row[]
  columns: readonly DataTableColumn<Row>[]
  rowKey: (row: Row) => string | number
  pageSize?: number
  filterable?: boolean
  filterLabel?: string
  emptyLabel?: string
  paginationLabel?: string
}>(), { pageSize: 10, filterLabel: 'Filter rows', emptyLabel: 'No results', paginationLabel: 'Table pages' })
const query = ref('')
const page = ref(1)
const sort = ref<{ key: string; direction: 'ascending' | 'descending' }>()
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const filtered = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  const rows = props.rows.filter(row => !term || props.columns.some(col => String(col.value(row) ?? '').toLocaleLowerCase().includes(term)))
  const column = props.columns.find(col => col.key === sort.value?.key)
  if (!column) return rows
  const direction = sort.value?.direction === 'ascending' ? 1 : -1
  return rows.sort((left, right) => {
    const a = column.value(left)
    const b = column.value(right)
    const comparison = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a ?? ''), String(b ?? ''))
    return direction * comparison
  })
})
const size = computed(() => Number.isFinite(props.pageSize) ? Math.max(1, Math.trunc(props.pageSize)) : 10)
const pageCount = computed(() => Math.ceil(filtered.value.length / size.value))
const visible = computed(() => filtered.value.slice((page.value - 1) * size.value, page.value * size.value))
watch([query, size], () => { page.value = 1 })
watch(pageCount, (count) => { page.value = Math.min(page.value, Math.max(1, count)) })

function sortBy(key: string) {
  sort.value = { key, direction: sort.value?.key === key && sort.value.direction === 'ascending' ? 'descending' : 'ascending' }
  page.value = 1
}
</script>

<template>
  <div :class="`${dsPrefix}-data-table`">
    <Input v-if="filterable" v-model="query" type="search" :aria-label="filterLabel" :placeholder="filterLabel" />
    <Table :caption="label">
      <thead>
        <tr>
          <th v-for="column in columns" :key="column.key" scope="col" :aria-sort="sort && sort.key === column.key ? sort.direction : undefined">
            <Button v-if="column.sortable" size="sm" intent="action" treatment="transparent" @click="sortBy(column.key)">
              {{ column.label }} <span v-if="sort?.key === column.key" aria-hidden="true">{{ sort?.direction === 'ascending' ? '↑' : '↓' }}</span>
            </Button>
            <template v-else>{{ column.label }}</template>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in visible" :key="rowKey(row)">
          <td v-for="column in columns" :key="column.key">
            <slot :name="'cell-' + column.key" :row="row" :value="column.value(row)">{{ column.value(row) }}</slot>
          </td>
        </tr>
        <tr v-if="!visible.length"><td :colspan="columns.length"><span role="status">{{ emptyLabel }}</span></td></tr>
      </tbody>
    </Table>
    <Pagination v-if="pageCount > 1" v-model="page" :count="pageCount" :label="paginationLabel" variant="numbered" />
  </div>
</template>

<style src="../../../styles/recipes/dataTable.scss" lang="scss" scoped />
