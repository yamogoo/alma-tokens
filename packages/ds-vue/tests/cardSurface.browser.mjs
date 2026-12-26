import {build} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const {output}=await build({logLevel:'error',build:{write:false,cssCodeSplit:false,rollupOptions:{
  input:'tests/cardSurface.fixture.ts',output:{format:'iife',inlineDynamicImports:true}}}})
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:580,height:780},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<div id="app"></div>')
 await page.addStyleTag({content:output.find(f=>f.fileName.endsWith('.css')).source})
 await page.addStyleTag({content:'section{display:grid;grid-template-columns:240px 240px;gap:16px;margin-bottom:6px}  .alma-card{padding:12px}  body{background:var(--alma-color-page-bg);color:var(--alma-color-text-primary-fg)} main{--alma-effect-elevation-2:0 2px 4px #0002;--alma-color-cardsurface-neutral-solid-default-bg:var(--alma-color-card-neutral-solid-bg);  --alma-color-cardsurface-accent-solid-default-bg:var(--alma-color-role-accent-500);  --alma-color-cardsurface-accent-solid-hover-bg-image:linear-gradient(red,blue);--alma-color-cardsurface-accent-solid-hover-bg-paint-opacity:.24} *{transition:none!important;animation:none!important}'})
 await page.addScriptTag({content:output.find(f=>f.type==='chunk').code})
 assert.deepEqual(errors,[])
 for(const mode of ['light','dark']){
   await page.evaluate(mode=>document.documentElement.dataset.theme=mode,mode)
   const samples=await page.evaluate(()=>[...document.querySelectorAll('section')].map(section=>
     [...section.querySelectorAll('article')].map(article=>[...article.querySelectorAll('.alma-card,[role=separator],[data-material]')].map(el=>{
       const s=getComputedStyle(el)
       return {size:[el.offsetWidth,el.offsetHeight],fill:s.backgroundColor,border:s.border,shadow:s.boxShadow,
         radius:s.borderRadius,foreground:s.color,role:el.getAttribute('role'),focus:el.tabIndex,
         treatment:el.getAttribute('data-panel-treatment'),material:el.getAttribute('data-material')}
     }))))
   assert.equal(samples.length,11)
   for(const [a,b] of samples){
     assert.ok(a.length>0)
     assert.deepEqual(a,b)
     assert.equal(a[0].focus,-1)
   }
   assert.equal(samples[3][0][0].fill,'rgba(0, 0, 0, 0)')
   assert.notEqual(samples[1][0][0].shadow,'none')
   assert.equal(samples[5][0][1].role,'separator')
   assert.equal(samples[6][0][1].material,'frostedGlass')
   assert.equal(samples[8][0].length,2)
   const open=page.getByRole('button',{name:'Open'})
   await page.evaluate(()=>document.fonts.ready)
   await open.blur()
   await open.hover()
   const layer=open.locator('.alma-interactive-card__surface')
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('.alma-interactive-card__surface'),'::before').opacity==='0.24',null,{timeout:4000})
   assert.equal(await layer.evaluate(el=>getComputedStyle(el,'::before').opacity),'0.24')
   await page.mouse.move(565,755)
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('.alma-interactive-card__surface'),'::before').backgroundImage==='none')
   assert.equal(await layer.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),'none')
   await open.focus()
   assert.ok(await open.evaluate(el=>document.activeElement===el))
   assert.equal(await page.getByRole('link',{name:'Unavailable'}).getAttribute('aria-disabled'),'true')
   assert.deepEqual(errors,[])
   if(process.env.CARD_REPORT)await page.screenshot({path:process.env.CARD_REPORT+'/'+mode+'.png'})
   console.log(mode,'Card, Surface and InteractiveCard samples passed')
 }
}finally{await browser.close()}
