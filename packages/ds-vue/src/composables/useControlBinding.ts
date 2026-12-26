import { computed } from 'vue'
import { useAlmaTheme } from './useAlmaTheme'

/** Public choices are validated independently from the private trigger recipe. */
export function useControlBinding() {
  const { theme } = useAlmaTheme()
  return computed(() => {
    const policy = theme.value.overrides.controlSurface
    return policy && !policy.intents.includes('neutral')
      ? { 'data-button-binding': 'trigger' as const }
      : { intent: 'neutral' as const }
  })
}
