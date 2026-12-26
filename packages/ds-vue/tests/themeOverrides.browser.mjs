import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {compileThemeOverrides,initialize} from '../../core/compiler/dist/index.js'
const core=initialize({revision:45}).config
const sheet=compileThemeOverrides(core,{revisionId:'core-15',version:'1.0.0'},{
  radiusBase:6,spacingBase:2,strokeBase:2,density:'compact',seeds:{blue:'#3377ff'},
  typography:{baseSize:18},dark:{roles:{accent:'blue'}}
})
const browser=await chromium.launch()
try{
 const page=await browser.newPage()
 const values=async(css,scoped)=>page.evaluate(({css,scoped,preview})=>{
   document.head.innerHTML=''
   const style=document.createElement('style')
   style.textContent=css
   document.head.append(style)
   document.body.innerHTML='<div id="scope"><section></section></div>'
   const root=document.documentElement
   const host=document.querySelector('#scope')
   const inner=host.firstElementChild
   for(const key of ['theme','density','platform'])delete root.dataset[key]
   if(scoped)for(const [key,value] of Object.entries(preview))host.style.setProperty(key,value)
   const read=el=>{
     const computed=getComputedStyle(el)
     return Object.fromEntries([...computed].filter(key=>key.startsWith('--alma-')).sort().map(key=>[key,computed.getPropertyValue(key).trim()]))
   }
   const result=[read(host)]
   if(!scoped){
     for(const theme of ['light','dark','alma-frost-light','alma-frost-dark']){
       Object.assign(root.dataset,{theme,platform:'desktop',density:'default'})
       result.push(read(root))
       Object.assign(inner.dataset,{theme:theme==='light'?'dark':'light',density:'compact'})
       result.push(read(inner))
     }
   }
   return result
 },{css,scoped,preview:sheet.preview})
 const full=await values(sheet.fullCss,false)
 const delta=await values(sheet.coreCss+sheet.overridesCss,false)
 const preview=await values(sheet.coreCss,true)
 for(const [i,row] of [...delta,preview[0]].entries()){
   const expected=full[i]??full[0]
   assert.ok(Object.keys(row).length>3000)
   for(const name of new Set([...Object.keys(row),...Object.keys(expected)]))
     assert.equal(row[name],expected[name],i+' '+name+' '+row[name]+' vs '+expected[name])
 }
 console.log('Computed CSS matches in',delta.length,'contexts and scoped preview')
}finally{await browser.close()}
