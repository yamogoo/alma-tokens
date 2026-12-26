<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed } from 'vue'
import MetaInfo from '../../data-display/meta-info/MetaInfo.vue'
import Text from '../../data-display/text/Text.vue'
import Footer from '../../layout/footer/Footer.vue'
import ProgressBar from '../progress-bar/ProgressBar.vue'

const props = withDefaults(defineProps<{
  title?: string
  status: string
  progress?: number
  authorName?: string
  date?: string
  version?: string
  progressLabel?: string
}>(), { title: 'Welcome', progressLabel: 'Startup progress' })
const attribution = computed(() => [props.authorName, props.date].filter(Boolean).join(' · '))
</script>

<template>
  <ark.section :class="`${dsPrefix}-splash-screen`" :aria-label="title">
    <div :class="`${dsPrefix}-splash-screen__body`">
      <slot name="logo" />
      <Text as="h1" variant="display-md"><slot name="title">{{ title }}</slot></Text>
    </div>
    <Footer :divider="false" :class="`${dsPrefix}-splash-screen__footer`">
      <ProgressBar :value="progress" :aria-label="progressLabel" />
      <Text as="p" variant="body-md" role="status">{{ status }}</Text>
      <MetaInfo v-if="attribution || version" :message="attribution" :version="version" />
    </Footer>
  </ark.section>
</template>

<style src="../../../styles/recipes/splashScreen.scss" lang="scss" scoped />
