import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import { h } from 'vue'
import { AlmaThemeProvider, Button, Input, Menu } from '../index'
import { defineTheme } from '../theme'

enableAutoUnmount(afterEach)
const theme = defineTheme({ name: 'Restricted', controlSurface: { intents: ['action', 'accent'] } })
it('keeps the built-in menu trigger independent of public intent capability', () => {
  const wrapper = mount(AlmaThemeProvider, { props: { theme }, slots: { default: () => h(Menu, { items: [] }) } })
  const trigger = wrapper.get('[data-button-binding="trigger"]')
  expect(trigger.attributes('data-button-intent')).toBeUndefined()
  expect(trigger.attributes('data-button-prominence')).toBeUndefined()
  expect(trigger.attributes('data-button-treatment')).toBe('solid')
})
it('rejects explicit unavailable neutral, including inherited component defaults', () => {
  expect(() => mount(AlmaThemeProvider, { props: { theme }, slots: { default: () => h(Button, { intent: 'neutral' }) } })).toThrow(/ControlSurface.neutral/)
  expect(() => defineTheme({ name: 'Child', base: theme, components: { Button: { defaults: { intent: 'neutral' } } } })).toThrow(/ControlSurface.neutral/)
  expect(mount(Button, { props: { intent: 'neutral' } }).attributes('data-button-intent')).toBe('neutral')
})
it('applies the effective button subset and omits the inactive prominence axis', () => {
  const scoped = defineTheme({ name: 'Restricted', controlSurface: { intents: ['action', 'accent'], buttonIntents: ['accent'] } })
  const render = (selection: Parameters<typeof defineTheme>[0]['controlSurface'], intent: 'action'|'accent' = 'accent') =>
    mount(AlmaThemeProvider, {
      props: { theme: defineTheme({ name: 'Child', base: scoped, controlSurface: selection }) },
      slots: { default: () => h(Button, { intent }) },
    }).get('button')
  expect(render(undefined).attributes('data-button-prominence')).toBeUndefined()
  expect(render({ intents: ['action', 'accent'], prominence:'low' }).attributes('data-button-prominence')).toBe('low')
  expect(() => render(undefined,'action')).toThrow(/ControlSurface.action/)
  expect(() => render({ intents: ['action','accent'], buttonIntents:['action','accent'] })).toThrow(/selection/)
  expect(mount(Button).attributes('data-button-prominence')).toBe('high')
})
it('omits disabled prominence in the field and its built-in stepper', () => {
  const wrapper = mount(AlmaThemeProvider, { props: { theme }, slots: { default: () => h(Input, { type: 'number' }) } })
  expect(wrapper.findAll('[data-prominence]')).toHaveLength(0)
  expect(wrapper.findAll('[data-button-binding="trigger"]')).toHaveLength(2)
})

it('maps historical Input presentations without publishing an intent, and validates explicit choices', () => {
  const limited = defineTheme({ name: 'Fields', base: theme, controlSurface: {
    intents: ['accent','action'], inputIntents: ['accent'],
  } })
  const field = (intent?:string) => mount(AlmaThemeProvider, {
    props: {theme:limited}, slots: {default:()=>h(Input,{intent})},
  }).get('.alma-input')
  for(const presentation of [undefined,'plain','primary']) {
    const wrapper = field(presentation)
    expect(wrapper.attributes('data-presentation')).toBe(presentation??'primary')
    expect(wrapper.attributes('data-intent')).toBeUndefined()
  }
  expect(field('accent').attributes('data-intent')).toBe('accent')
  for(const unavailable of ['neutral','action','missing'])expect(()=>field(unavailable)).toThrow(/Unavailable Input/)
  expect(mount(Input,{props:{intent:'plain'}}).attributes('data-intent')).toBe('plain')
  expect(()=>defineTheme({name:'Expanded',base:limited,controlSurface:{intents:['accent','action'], inputIntents:['action']}})).toThrow(/Input/)
})
