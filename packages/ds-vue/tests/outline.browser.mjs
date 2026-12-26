import {build} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const {output}=await build({logLevel:'error',build:{write:false,cssCodeSplit:false,rollupOptions:{
  input:'tests/outline.fixture.ts',output:{format:'iife',inlineDynamicImports:true}}}})
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:900,height:1200},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<div id="app"></div>')
 await page.addStyleTag({content:output.find(f=>f.fileName.endsWith('.css')).source})
 await page.addStyleTag({content:'main{width:400px} *{transition:none!important;animation:none!important}'})
 await page.addScriptTag({content:output.find(f=>f.type==='chunk').code})
 assert.deepEqual(errors,[])
 for(const mode of ['light','dark']){
   await page.evaluate(mode=>document.documentElement.dataset.theme=mode,mode)
   const geometry=async width=>page.evaluate(width=>{
     for(const el of document.querySelectorAll('[data-example=outline] .alma-button,[data-example=outline] .alma-input')){
       el.style.setProperty('--alma-sizing-archetype-control-'+el.dataset.size+'-borderwidth',width)
     }
     return [...document.querySelectorAll('[data-example=outline] .alma-button,[data-example=outline] .alma-input')].map(el=>{
       const s=getComputedStyle(el)
       return {size:[el.offsetWidth,el.offsetHeight,s.borderRadius],box:s.boxSizing,width:s.borderWidth,stroke:s.boxShadow}
     })
   },width)
   const thin=await geometry('0.5px'),thick=await geometry('2px')
   assert.deepEqual(thin.map(t=>t.size),thick.map(t=>t.size))
   assert.equal(thick[2].width,'2px')
   assert.ok(thick[0].stroke.includes('2px'))
   assert.ok(thick.slice(0,4).every(t=>t.box==='border-box'))
   await geometry('')
   const sample=await page.evaluate(()=>{
     const ctx=document.createElement('canvas').getContext('2d')
     function alpha(color){
       ctx.clearRect(0,0,1,1)
       ctx.fillStyle=color
       ctx.fillRect(0,0,1,1)
       return ctx.getImageData(0,0,1,1).data[3]
     }
     const inspect=el=>{
       const s=getComputedStyle(el)
       return {size:[el.offsetWidth,el.offsetHeight],fill:alpha(s.backgroundColor),stroke:s.boxShadow,
         border:alpha(s.borderColor),focus:s.outlineStyle,color:s.color,level:el.getAttribute('data-prominence')}
     }
     const examples=[...document.querySelectorAll('[data-example]')].map(group=>
       [...group.querySelectorAll('.alma-button,.alma-input')].map(inspect))
     const states=Object.fromEntries([...document.querySelectorAll('main > .alma-button')].map(el=>[el.innerText.toLowerCase(),inspect(el)]))
     return {examples,states,cards:[...document.querySelectorAll('[data-slot=card],.alma-interactive-card__surface')].map(inspect)}
   })
   const outline=sample.examples.at(-1)
   assert.equal(outline.length,5,JSON.stringify(sample))
   for(const variant of sample.examples)assert.deepEqual(variant.map(x=>x.size),outline.map(x=>x.size))
   for(const control of outline.slice(0,4)){
     assert.equal(control.fill,0)
     assert.equal(control.level,null)
   }
   assert.notEqual(outline[0].stroke,'none')
   assert.ok(outline[2].border>0&&outline[3].border>0)
   assert.ok(sample.states.hover.fill>0&&sample.states.selected.fill>0)
   assert.notEqual(sample.states.focused.focus,'none')
   assert.ok(await page.getByRole('button',{name:'disabled',exact:true}).isDisabled())
   assert.equal(sample.cards.length,3)
   assert.ok(sample.cards.every(item=>!item.fill&&item.stroke!=='none'))
   assert.equal(await page.locator('[data-slot=card] [data-material=frostedGlass]').count(),1)
   assert.deepEqual(errors,[])
   console.log(mode,'Outline layout, stroke, states, focus, native disabled and card materials passed')
 }
}finally{await browser.close()}
