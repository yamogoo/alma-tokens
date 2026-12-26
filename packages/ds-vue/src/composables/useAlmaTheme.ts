import {
  computed, defineComponent, h, inject, onMounted, provide, ref, watchEffect,
  type ComputedRef, type InjectionKey, type PropType,
} from 'vue'
import { defaultTheme, withOverrides, type AlmaTheme, type AlmaThemeOverrides, type Density } from '../theme'
import type { ThemeMode } from './useTheme'
import { provideIconLibraries, type IconLibrary } from '../icons/libraries'
import { provideSurfaceSeparator } from './surfaceBorder'
import { themeStyles } from './themeStyles'

interface Context {
  theme: ComputedRef<AlmaTheme>
  components: ComputedRef<AlmaTheme['components']>
  mode: ComputedRef<ThemeMode | undefined>
  density: ComputedRef<Density | undefined>
}
const key: InjectionKey<Readonly<Context>> = Symbol('Alma theme preset')

export function useAlmaTheme(): Readonly<Context> {
  return inject(key, null) ?? Object.freeze({
    theme: computed(() => defaultTheme),
    components: computed(() => defaultTheme.components),
    mode: computed(() => undefined),
    density: computed(() => undefined),
  })
}

export const AlmaThemeProvider = defineComponent({
  name: 'AlmaThemeProvider',
  props: {
    as: { type: String, default: 'div' },
    theme: Object as PropType<AlmaTheme>,
    iconLibraries: Array as PropType<readonly IconLibrary[]>,
    overrides: Object as PropType<AlmaThemeOverrides>,
    mode: String as PropType<ThemeMode>,
    density: String as PropType<Density>,
  },
  setup(props, { slots }) {
    const parent = useAlmaTheme()
    provideSurfaceSeparator(null)
    provideIconLibraries(() => props.iconLibraries)
    const theme = computed(() => {
      let selected = props.theme ?? parent.theme.value
      // A nested visual preset carries its own palette but inherits the build target.
      if(!selected.platform && parent.theme.value.platform)
        selected=withOverrides(selected,{platform:parent.theme.value.overrides.platform})
      return props.overrides === undefined ? selected : withOverrides(selected, props.overrides)
    })
    const system = ref<'light' | 'dark'>('light')
    provide(key, Object.freeze({
      theme,
      components: computed(() => theme.value.components),
      mode: computed(() => props.mode === 'system' ? system.value : props.mode ?? parent.mode.value),
      density: computed(() => props.density ?? parent.density.value),
    }))
    const css = computed(() => themeStyles(theme.value, parent.theme.value))
    onMounted(() => watchEffect(cleanup => {
      if (props.mode !== 'system') return
      const media = window.matchMedia?.('(prefers-color-scheme: dark)')
      if (!media) return
      const sync = () => { system.value = media.matches ? 'dark' : 'light' }
      sync()
      media.addEventListener('change', sync)
      cleanup(() => media.removeEventListener('change', sync))
    }))
    return () => {
      const mode = props.mode === 'system' ? system.value : props.mode
      return h(props.as, {
        'data-alma-theme': theme.value.name,
        'data-theme': mode,
        'data-alma-built-platform':theme.value.platform?.context.profileId,
        'data-platform':theme.value.platform?.context.profileId,
        'data-density': props.density,
        style: mode ? { colorScheme: mode } : undefined,
      }, [
        slots.default?.(),
        css.value ? h('style', { innerHTML: css.value }) : null,
      ])
    }
  },
})
