import {build} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const {output}=await build({logLevel:'error',build:{write:false,cssCodeSplit:false,rollupOptions:{
  input:'tests/typography.fixture.ts',output:{format:'iife',inlineDynamicImports:true}}}})
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:900,height:1200},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<div id="app"></div>')
 await page.addStyleTag({content:output.find(f=>f.fileName.endsWith('.css')).source})
 await page.addStyleTag({content:'main{overflow-wrap:anywhere} *{transition:none!important;animation:none!important}'})
 await page.addScriptTag({content:output.find(f=>f.type==='chunk').code})
 assert.deepEqual(errors,[])
 for(const mode of ['light','dark']){
  await page.evaluate(mode=>document.documentElement.dataset.theme=mode,mode)
  for(const width of [320,360,768,1440]){
    await page.setViewportSize({width,height:900})
    const values=await page.evaluate(()=>[...document.querySelectorAll('[data-fs]')].map(el=>{
      const style=getComputedStyle(el.firstElementChild)
      return [style.fontSize,style.lineHeight,el.dataset.fs+'px',el.dataset.lh+'px']
    }))
    assert.equal(values.length,15)
    for(const [fs,lh,size,leading] of values)assert.deepEqual([fs,lh],[size,leading])
    assert.deepEqual(await page.locator('[data-old]').evaluateAll(els=>els.map(el=>getComputedStyle(el).fontSize)),['14px','11px'])
    const check=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      [...document.querySelectorAll('[data-fs],.alma-button,.alma-input')].every(el=>el.scrollHeight<=el.clientHeight+1)))
    await check()
    const zoom=await page.addStyleTag({content:'html{zoom:2}.alma-text{letter-spacing:.12em!important;word-spacing:.16em!important;line-height:1.5!important}'})
    await check()
    await zoom.evaluate(el=>el.remove())
  }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
