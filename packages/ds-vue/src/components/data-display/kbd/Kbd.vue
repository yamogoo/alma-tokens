<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Text from '../text/Text.vue'
</script>

<template><Text as="kbd" :class="`${dsPrefix}-kbd`" variant="label-sm" color="secondary"><slot /></Text></template>

<style src="../../../styles/recipes/kbd.scss" lang="scss" scoped />
