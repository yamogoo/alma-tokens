import assert from 'node:assert/strict'
import { build } from 'vite'
import { chromium } from 'playwright'

const {output}=await build({logLevel:'error',build:{write:false,cssCodeSplit:false,
  rollupOptions:{input:'tests/inputRevision.fixture.ts',output:{format:'iife',inlineDynamicImports:true}}}})
const browser=await chromium.launch()
try{
  const page=await browser.newPage({viewport:{width:1000,height:3300},reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setContent('<div id="app"></div>')
  await page.addStyleTag({content:output.find(f=>f.fileName.endsWith('.css')).source})
  await page.addStyleTag({content:'* { transition: none !important; animation: none !important }'})
  await page.addScriptTag({content:output.find(f=>f.type==='chunk').code})
  const snapshot=el=>{
    const style=getComputedStyle(el)
    const input=el.querySelector('input')
    return [style.backgroundColor,style.borderColor,style.color,style.opacity,style.boxShadow,
      getComputedStyle(input).color,getComputedStyle(input).caretColor,input.disabled,
      input.getAttribute('aria-invalid'),input.getAttribute('aria-label')]
  }
  let pairs=0
  for(const mode of ['light','dark']){
    const fields=i=>page.locator('#'+mode+i+' .alma-input')
    assert.equal(await fields(0).count(),10)
    for(let index=0;index<10;index++){
      const captures=[]
      for(const revision of [0,1,2]){
        await page.mouse.move(0,3299)
        await page.evaluate(()=>document.activeElement.blur())
        const el=fields(revision).nth(index)
        const values=[await el.evaluate(snapshot)]
        if(index!==8){
          await el.hover()
          values.push(await el.evaluate(snapshot))
          await page.mouse.down()
          values.push(await el.evaluate(snapshot))
          await page.mouse.up()
          await el.locator('input').focus()
          values.push(await el.evaluate(snapshot))
        }
        if(revision){
          assert.deepEqual(values,captures,mode+' field '+index+' revision '+revision)
          pairs+=values.length
        }else captures.push(...values)
      }
    }
  }
  assert.deepEqual(errors,[])
  console.log(pairs+' Input comparisons passed')
}finally{await browser.close()}
