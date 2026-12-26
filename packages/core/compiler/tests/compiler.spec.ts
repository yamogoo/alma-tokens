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
  const css=api.registryStylesheet(registry,{prefix:'alma'},'css')
  expect(css).toContain('--alma-')
  expect(api.registryStylesheet(structuredClone(registry),{prefix:'alma'},'css')).toEqual(css)
},60000)
