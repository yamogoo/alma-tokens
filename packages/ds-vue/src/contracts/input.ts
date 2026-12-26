import type { RadiusStrategy } from './control'
import type { InputSize, InputTreatment, Visual } from './visual'
import type { InputStepperAxes } from '../components/forms/input-stepper/InputStepper.vue'

export type InputPresentation = import('@alma-tokens/tokens/recipe-facets').InputPresentation
export type InputIntent = Visual['Input']['intent'] | (string & {})
export type InputProminence = Visual['Input']['prominence']

/** Shared by standalone fields, groups and individual code cells. */
export interface InputSurfaceProps {
  size?: InputSize
  radiusStrategy?: RadiusStrategy
  /** Local styling, independent of the semantic intent. */
  presentation?: InputPresentation
  /** Optional semantic intent. Legacy primary and plain values select presentation. */
  intent?: InputIntent
  /** Surface fill, independent of prominence. */
  treatment?: InputTreatment
  /** Tone within the selected intent and treatment. */
  prominence?: InputProminence
  disabled?: boolean
  readonly?: boolean
  invalid?: boolean
  success?: boolean
  warning?: boolean
}

export interface InputProps extends InputSurfaceProps {
  modelValue?: string | number
  defaultValue?: string | number
  type?: string
  /** Render the same control surface as a native button for activation. */
  as?: 'input' | 'button'
  /** Individual visual overrides for the two number controls. */
  stepper?: InputStepperAxes
  incrementLabel?: string
  decrementLabel?: string
}
