import { axes, builtins, type Visual } from './visual'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
export const buttonIntents = axes.Button.intent
export type ButtonIntent = Visual['Button']['intent']
export type ButtonTreatment = Visual['Button']['treatment']
export type ButtonInset = Visual['Button']['insetInlineStart']
export type ButtonState = 'default' | 'hover' | 'pressed' | 'focused' | 'selected' | 'disabled'
export interface ButtonContract {
  /** Semantic surface intent. Defaults to accent in the current Figma contract. */
  intent?: ButtonIntent
  /** Surface treatment, independent of intent. Defaults to solid. */
  treatment?: ButtonTreatment
  /** Visual prominence. Debug is authored only at high prominence. */
  prominence?: Visual['Button']['prominence']
  /** System radius, capsule, or a radius derived from the parent control's inset. */
  radiusStrategy?: Visual['Button']['radiusStrategy']
  /** Leading edge. Use the control's inline padding or match its vertical padding. */
  insetInlineStart?: ButtonInset
  /** Trailing edge. Use the control's inline padding or match its vertical padding. */
  insetInlineEnd?: ButtonInset
  /** Optional visual preview state. Omit for native hover/active/focus. */
  state?: ButtonState
  /** @deprecated Legacy appearance alias. Use intent and treatment. */
  variant?: 'solid' | 'transparent'
  size?: Visual['Button']['size']
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  /** Toggle value, defaulting to false. Supplying it enables aria-pressed. */
  pressed?: boolean
}
export function buttonAttributes(props: ButtonContract, hasPressed = props.pressed !== undefined, internal = false) {
  const intent = internal ? undefined : props.intent ?? (props.variant === 'transparent' ? 'action' : builtins.Button.intent)
  if(props.treatment==='outline' && (props.prominence==='medium'||intent==='debug'))
    throw Error('Unavailable Outline combination')
  const modern = internal ||
    props.intent !== undefined ||
    props.treatment !== undefined ||
    props.prominence !== undefined ||
    props.radiusStrategy !== undefined ||
    props.state !== undefined ||
    props.size === 'xl'
  return {
    'data-size': props.size ?? builtins.Button.size,
    'data-intent': intent,
    'data-treatment': props.treatment ?? props.variant ?? builtins.Button.treatment,
    'data-prominence': internal ? undefined : intent === 'debug' ? 'high' : (props.prominence ?? builtins.Button.prominence),
    'data-inset-inline-start': props.insetInlineStart ?? builtins.Button.insetInlineStart,
    'data-inset-inline-end': props.insetInlineEnd ?? builtins.Button.insetInlineEnd,
    'data-static-state': props.state !== undefined || undefined,
    'data-state': props.disabled ? 'disabled' : props.state,
    'data-button-contract': modern ? 'surface' : undefined,
    'data-button-intent': intent,
    'data-button-treatment': props.treatment ?? props.variant ?? builtins.Button.treatment,
    'data-button-prominence': internal ? undefined : intent === 'debug' ? 'high' : (props.prominence ?? builtins.Button.prominence),
    'data-button-radius': props.radiusStrategy ?? builtins.Button.radiusStrategy,
    'data-button-inset-start': props.insetInlineStart ?? builtins.Button.insetInlineStart,
    'data-button-inset-end': props.insetInlineEnd ?? builtins.Button.insetInlineEnd,
    'data-radius-strategy': props.radiusStrategy ?? builtins.Button.radiusStrategy,
    'data-button-state': props.disabled ? 'disabled' : props.state,
    disabled: props.disabled || props.state === 'disabled' || undefined,
    'aria-pressed': hasPressed ? props.pressed : props.state === 'selected' ? true : undefined,
  }
}
/** Native button semantics: Enter/Space activate; disabled prevents activation; pressed is optional. */
export function buttonClasses({
  variant = builtins.Button.treatment,
  treatment,
  size = builtins.Button.size,
}: ButtonContract): string[] {
  return [`${dsPrefix}-button`, `${dsPrefix}-button--${treatment ?? variant}`, `${dsPrefix}-button--${size}`]
}
