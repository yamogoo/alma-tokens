import { expect, it } from 'vitest'
import * as api from '../src'

it('resolves and validates a component with an explicit catalog in Node', () => {
  const product = api.emptyProduct()
  product.definitions.sample = api.definition('sample','Sample',[{id:'root',name:'Root',component:'text',label:'Example'}])
  const context = { catalog: { text: {name:'Text',group:'Content',axes:{},outlets:{},required:[]} }, dimensions:{}, variants:{} }
  expect(api.validateComposition(product,context)).toEqual([])
  expect(api.resolveComponent(product,context,'sample').issues).toEqual([])
  expect(api.validateComposition(product,{ ...context, catalog:{} }).length).toBeGreaterThan(0)
})

it('keeps Core 44 and produces the same web output after a registry round trip', () => {
  const config=api.normalizeEditorConfig(api.defaultConfig())
  const registry=api.readRegistry(config)
  expect(registry.coreVersion).toBe(44)
  const types=new Map(registry.tokens.map(t=>[t.metadata.id,t.semanticType]))
  expect(types.size).toBe(registry.tokens.length)
  expect(types.get('zIndex/0')).toBe('zIndex')
  expect(types.get('platform/interaction/minTargetSize')).toBe('sizing')
  expect(types.get('typography/config/baseSize')).toBe('fontSize')
  expect(types.get('typography/config/lineHeightStep')).toBe('dimension')
  expect(types.get('theme/default/composed/modal/footer/inset/inline')).toBe('spacing')
  expect(registry.diagnostics.filter(d=>d.code==='unclassified-dimension')).toEqual([])
  const css=api.registryStylesheet(registry,{prefix:'alma'},'css')
  expect(css).toContain('--alma-')
  expect(api.registryStylesheet(structuredClone(registry),{prefix:'alma'},'css')).toEqual(css)
},60000)
