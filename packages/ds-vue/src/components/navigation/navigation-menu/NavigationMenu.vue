<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { NavigationMenu } from '@ark-ui/vue/navigation-menu'
import Button from '../../actions/button/Button.vue'
import { safeLinkHref } from '../../../composables/safeLink'

export interface NavigationLink { label: string; href: string; current?: boolean }
export interface NavigationGroup { value: string; label: string; links: readonly NavigationLink[] }
defineProps<{ label: string; groups: readonly NavigationGroup[] }>()
</script>

<template>
  <NavigationMenu.Root :aria-label="label">
    <NavigationMenu.List :class="`${dsPrefix}-navigation-menu`">
      <NavigationMenu.Item v-for="group in groups" :key="group.value" :value="group.value">
        <NavigationMenu.Trigger as-child>
          <Button size="md" intent="action" treatment="transparent">{{ group.label }}</Button>
        </NavigationMenu.Trigger>
        <NavigationMenu.Content :class="`${dsPrefix}-floating-panel ${dsPrefix}-navigation-menu__content`">
          <NavigationMenu.Link
            v-for="link in group.links" :key="link.href" :href="safeLinkHref(link.href)"
            :current="link.current" :class="`${dsPrefix}-catalog-option`"
          >{{ link.label }}</NavigationMenu.Link>
        </NavigationMenu.Content>
      </NavigationMenu.Item>
    </NavigationMenu.List>
    <NavigationMenu.ViewportPositioner :class="`${dsPrefix}-catalog-positioner`"><NavigationMenu.Viewport /></NavigationMenu.ViewportPositioner>
  </NavigationMenu.Root>
</template>

<style src="../../../styles/recipes/navigationMenu.scss" lang="scss" scoped />
