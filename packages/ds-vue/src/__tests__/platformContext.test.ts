import {expect,it} from 'vitest'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {AlmaThemeProvider,defineTheme,defaultTheme} from '../index'
import {themeStyles} from '../composables/themeStyles'

it('keeps sparse authored overrides distinct from resolved platform and density scopes',()=>{
  const path='component.default.archetypes.control.size.md.height'
  const local={name:'hmi' as const,capabilities:{rotary:true,keyboard:true},interaction:{minTargetSize:64},
    geometry:{[path]:{reference:'sizing.7',density:{compact:'sizing.6'}}}}
  const theme=defineTheme({name:'Panel',platform:local})
  const child=defineTheme({name:'Child',base:theme})
  expect(child.platform).toBe(theme.platform)
  expect(child.platform!.context.capabilities).toMatchObject({touch:true,rotary:true,keyboard:true,hover:false})
  expect(child.overrides.platform).toEqual(local)
  expect(Object.isFrozen(child.platform!.context.geometry[path].compact)).toBe(true)
  expect(themeStyles(child,theme)).toContain('--alma-sizing-archetype-control-md-height:var(--alma-sizing-size-6)')
  expect(defaultTheme.platform).toBeUndefined()
})
it('isolates platform scopes and inherits the target through nested visual providers in SSR',async()=>{
  async function render(name:'desktop'|'web'){
    const theme=defineTheme({name,platform:{name}})
    return renderToString(createSSRApp({render:()=>h(AlmaThemeProvider,{theme},()=>h(AlmaThemeProvider,{theme:defaultTheme}))}))
  }
  const [desktop,web]=await Promise.all([render('desktop'),render('web')])
  expect(desktop.match(/data-alma-built-platform="desktop"/g)).toHaveLength(2)
  expect(web).not.toContain('data-alma-built-platform="desktop"')
  expect(web).toEqual(await render('web'))
})
