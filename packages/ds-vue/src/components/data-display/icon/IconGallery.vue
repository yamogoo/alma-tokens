<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { iconFullNames, legacyIconFullNames } from 'alma-icons/metadata'
import { computed, ref, useId, watch } from 'vue'
import license from '../../../../node_modules/alma-icons/LICENSE?raw'
import Button from '../../actions/button/Button.vue'
import Input from '../../forms/input/Input.vue'

withDefaults(defineProps<{ size?: number }>(), { size: 24 })

const icons = [...new Set([...iconFullNames, ...legacyIconFullNames])]
  .sort((left, right) => left.localeCompare(right, 'en'))
const assetDirectory = import.meta.env.DEV ? '/node_modules/alma-icons/icons' : './alma-gallery-icons'
const entries = icons.map(name => ({
  name,
  searchName: name.toLowerCase(),
  mask: `url("${assetDirectory}/${encodeURIComponent(name)}.svg")`,
}))
const licenseUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(license)}`
const pageSize = 96
const searchId = useId()
const query = ref('')
const page = ref(1)
const matches = computed(() => {
  const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return entries.filter(entry => terms.every(term => entry.searchName.includes(term)))
})
const pageCount = computed(() => Math.ceil(matches.value.length / pageSize))
const visible = computed(() => matches.value.slice((page.value - 1) * pageSize, page.value * pageSize))

watch(query, () => { page.value = 1 })
</script>

<template>
  <ark.section class="icon-gallery" aria-label="Alma Icons gallery">
    <div class="icon-gallery__toolbar">
      <div class="icon-gallery__search">
        <label :for="searchId">Search icons</label>
        <Input :id="searchId" v-model="query" type="search" />
      </div>
      <nav v-if="pageCount > 1" class="icon-gallery__pages" aria-label="Icon pages">
        <Button size="sm" intent="action" treatment="transparent" :disabled="page === 1" @click="page--">Previous</Button>
        <Button size="sm" intent="action" treatment="transparent" :disabled="page === pageCount" @click="page++">Next</Button>
      </nav>
    </div>
    <p class="story-caption" role="status">
      {{ matches.length.toLocaleString('en') }} of {{ entries.length.toLocaleString('en') }} icons
      <template v-if="pageCount > 1"> · Page {{ page }} of {{ pageCount }}</template>
    </p>
    <ul v-if="visible.length" class="icon-gallery__grid" aria-label="Icon variants">
      <li v-for="{ name, mask } in visible" :key="name" class="icon-gallery__item">
        <span
          class="icon-gallery__preview"
          :style="{ '--gallery-icon-mask': mask, '--gallery-icon-size': `${size}px` }"
          aria-hidden="true"
        />
        <code>{{ name }}</code>
      </li>
    </ul>
    <p v-else>No matching icons.</p>
    <a class="story-caption" :href="licenseUrl" download="alma-icons-LICENSE.txt">Alma Icons license</a>
  </ark.section>
</template>

<style src="../../../styles/recipes/iconGallery.scss" lang="scss" scoped />
