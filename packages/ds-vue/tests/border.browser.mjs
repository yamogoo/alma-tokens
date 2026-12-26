import {build} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const {output}=await build({logLevel:'error',build:{write:false,cssCodeSplit:false,rollupOptions:{
  input:'tests/border.fixture.ts',output:{format:'iife',inlineDynamicImports:true}}}})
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

 await page.addStyleTag({content:`
  main {--alma-color-card-neutral-solid-border-separator:rgb(20,40,60);
    --alma-color-cardsurface-accent-outline-default-border-separator:rgb(13,103,203);
    --alma-color-cardsurface-accent-outline-pressed-border-separator:rgb(23,113,213)}
 `})
 const color=id=>page.locator('#'+id).evaluate(el=>getComputedStyle(el).backgroundColor)
 for(const mode of ['light','dark']){
   await page.evaluate(mode=>document.documentElement.dataset.theme=mode,mode)
   assert.equal(await color('missing'),await color('semantic'))
   assert.equal(await color('nested'),await color('semantic'))
   assert.equal(await color('outer'),'rgb(20, 40, 60)')
   assert.equal(await color('sibling'),await color('outer'))
   assert.equal(await color('inner'),'rgb(13, 103, 203)')
   await page.getByRole('button').click()
   assert.equal(await color('inner'),'rgb(23, 113, 213)')
   await page.getByRole('button').click()
   assert.deepEqual(errors,[])
   console.log(mode,'Nested surface, state, theme and independent separator passed')
 }
}finally{await browser.close()}
