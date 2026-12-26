import {build} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFileSync,readFileSync} from 'node:fs'
const {output}=await build({logLevel:'error',build:{write:false,cssCodeSplit:false,rollupOptions:{
  input:'tests/recipePilot.fixture.ts',output:{format:'iife',inlineDynamicImports:true}}}})
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:900,height:1200},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<div id="app"></div>')
 await page.addStyleTag({content:output.find(f=>f.fileName.endsWith('.css')).source})
 await page.addStyleTag({content:'main{width:400px} *{transition:none!important;animation:none!important}'})
 await page.addScriptTag({content:output.find(f=>f.type==='chunk').code})
 const triggers=page.locator('.alma-select__trigger')
 assert.equal(await triggers.count(),6)
 const samples={}
 for(const mode of ['light','dark'])for(const density of ['default','compact','comfortable'])for(const dir of ['ltr','rtl']){
   const sample=await page.evaluate(({mode,density,dir})=>{
     const root=document.documentElement
     root.dataset.theme=mode
     root.dataset.density=density
     root.dir=dir
     return [...document.querySelectorAll('.alma-button,.alma-input,.alma-select__trigger,.alma-sidebar,.alma-sidebar__main,.alma-sidebar__bottom')].map(el=>{
       const s=getComputedStyle(el)
       return Object.fromEntries(['backgroundColor','opacity','color','borderColor','borderWidth','borderStyle','borderRadius','padding','gap','fontFamily','fontSize','lineHeight','fontWeight','letterSpacing','width','height','boxShadow'].map(key=>[key,s[key]]))
     })
   },{mode,density,dir})
   samples[[mode,density,dir].join('/')]=sample
   const trigger=triggers.first()
   const actual=await trigger.evaluate(el=>{
     const s=getComputedStyle(el)
     return ['--alma-color-control-input-bg','--alma-color-control-input-border','--alma-sizing-spacing-control','--alma-sizing-radius-control','--alma-sizing-strokewidth-2','--alma-control-radius-base'].map(p=>s.getPropertyValue(p).trim())
   })
   assert.ok(actual.every(Boolean))
   assert.equal(actual[3],actual[5])
   assert.equal(actual[4],sample[2].borderWidth)
 }
 if(process.env.WRITE_BASELINE)writeFileSync(process.env.WRITE_BASELINE,JSON.stringify(samples,null,2))
 if(process.env.COMPARE_BASELINE)assert.deepEqual(samples,JSON.parse(readFileSync(process.env.COMPARE_BASELINE,'utf8')))
 await triggers.first().focus()
 await page.keyboard.press('Enter')
 await page.getByRole('option',{name:'Beta'}).first().waitFor()
 await page.keyboard.press('Escape')
 assert.deepEqual(errors,[])
 console.log('Pilot fixtures passed across '+Object.keys(samples).length+' contexts')
}finally{await browser.close()}
