import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const runtime = fileURLToPath(new URL('../../tokens/css/alma.css', import.meta.url));
const componentStyles = fileURLToPath(new URL('../dist/styles.css', import.meta.url));
const contract = JSON.parse(await readFile(new URL('../src/contracts/button.json', import.meta.url), 'utf8'));
const prefix = /dsPrefix = "([^"]+)"/.exec(await readFile(new URL('../../tokens/prefix.ts',import.meta.url),'utf8'))[1];
const reportDirectory = process.env.ALMA_AUDIT_DIR;
const baseline = process.env.ALMA_BASELINE_CSS;
const browser = await chromium.launch({headless:true});
try {
  const page = await browser.newPage({viewport:{width:1200,height:800}});
  const css = await readFile(runtime,'utf8');
  await page.setContent(`<style>${css}</style><div id="light" data-theme="light" data-density="comfortable"><div id="dark" data-theme="dark" data-density="compact"><div id="inner" data-theme="light" data-density="comfortable"><span id="probe"></span></div></div></div>`);
  const measure = async (id,property) => page.locator(id).evaluate((el, name)=>getComputedStyle(el).getPropertyValue(name).trim(),`--${prefix}-${property}`);
  const themeToken='color-dialog-bg',densityToken='sizing-archetype-control-md-height',fontToken='typography-display-lg-fontsize';
  const light=await measure('#light',themeToken),dark=await measure('#dark',themeToken);
  assert.notEqual(light,dark);
  assert.equal(await measure('#inner',themeToken),light);
  assert.equal(await measure('#inner',densityToken),await measure('#light',densityToken));
  assert.notEqual(await measure('#inner',densityToken),await measure('#dark',densityToken));
  await page.locator('#inner').evaluate(el=>el.removeAttribute('data-theme'));
  assert.equal(await measure('#inner',themeToken),dark);
  await page.locator('#inner').evaluate(el=>el.setAttribute('data-theme','light'));
  assert.equal(await measure('#inner',themeToken),light);
  await page.locator('#inner').evaluate(el=>el.setAttribute('data-density','default'));
  assert.equal(await measure('#inner',densityToken),await measure('html',densityToken));
  await page.locator('#inner').evaluate((el,prefix)=>el.style.setProperty(`--${prefix}-sizing-size-control`,'77px'),prefix);
  assert.equal(await measure('#inner',densityToken),'77px');
  await page.locator('#inner').evaluate((el,prefix)=>el.style.removeProperty(`--${prefix}-sizing-size-control`),prefix);
  const wideFont=await measure('#inner',fontToken);
  await page.setViewportSize({width:700,height:800});
  assert.notEqual(await measure('#inner',fontToken),wideFont);
  assert.equal(await measure('#inner',fontToken),await measure('html',fontToken));
  await page.locator('#inner').evaluate((el,prefix)=>el.style.setProperty(`--${prefix}-color-palette-deepblue-500`,'#123456'),prefix);
  assert.equal(await measure('#inner','color-role-accent-500'),'#123456');
  await page.locator('#inner').evaluate((el,prefix)=>el.style.setProperty(`--${prefix}-color-modal-bg`,'#234567'),prefix);
  assert.equal(await measure('#probe',themeToken),'#234567');
  await page.locator('#probe').evaluate((el,prefix)=>el.style.setProperty(`--${prefix}-color-dialog-bg`,'#345678'),prefix);
  assert.equal(await measure('#probe',themeToken),'#345678');
  assert.equal(await measure('#light',themeToken),light);
  await page.setViewportSize({width:1200,height:800});

  if(reportDirectory){
    const migration = baseline && JSON.parse(await readFile(new URL('../../../reports/runtime-token-migration.json', import.meta.url), 'utf8'));
    await mkdir(reportDirectory,{recursive:true});
    const audit=async (stylesheet,legacy=false,buttons=false)=>{
      await page.setContent(`<style>${stylesheet}
*,*::before,*::after{transition:none!important;animation:none!important}</style><div id="sample"></div>`);
      const names = legacy?Object.fromEntries(Object.entries(migration.renamed).filter(([old])=>old.startsWith('theme-default-models-surface-')).map(([old,name])=>[name,old])):{};
      return page.evaluate(({prefix,names,variants,buttons})=>{
        const documentRoot=document.documentElement,probe=document.getElementById('sample');
        const cv=document.createElement('canvas');cv.width=cv.height=1;
        const context=cv.getContext('2d',{willReadFrequently:true});
        const parse=(color)=>{
          // Convert OKLCH through the browser's CSS Color implementation.
          // Preserve float alpha for contrast evaluation before canvas fallback.
          if(color.startsWith('oklch(')){
            probe.style.color=`rgb(from ${color} r g b / alpha)`;
            color=getComputedStyle(probe).color;
          }
          if(color.startsWith('color(srgb ')){
            const values=color.slice(11,-1).split(/[ /]+/).map(Number);return [...values.slice(0,3),values[3]??1];
          }
          if(/^rgba?\(/.test(color)){
            const values=color.match(/[\d.]+/g).map(Number);return [...values.slice(0,3).map(v=>v/255),values[3]??1];
          }
          context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);
          return [...context.getImageData(0,0,1,1).data].map(v=>v/255);
        };
        const token=(name)=>{
          const id=`--${prefix}-${names[name]??name}`;
          if(!getComputedStyle(probe).getPropertyValue(id).trim())return null;
          probe.style.color=`var(${id})`;
          return parse(getComputedStyle(probe).color);
        };
        const compose=(fg,bg)=>{const a=fg[3]+bg[3]*(1-fg[3]);return [...[0,1,2].map(i=>a?(fg[i]*fg[3]+bg[i]*bg[3]*(1-fg[3]))/a:0),a];};
        const luminance=c=>c.slice(0,3).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
        const ratio=(fg,bg)=>{const a=luminance(fg),b=luminance(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
        const records=[],states=[];
        for(const theme of ['light','dark']){
          documentRoot.dataset.theme=theme;
          const canvas=token('color-canvas-bg');
          const page=compose(token('color-page-bg'),canvas);
          const surfaces={page,canvas};
          for(const name of ['panel','sidebar-default','modal','popover-default','popover-inverse','card-neutral-subtle','card-accent-subtle','card-info-subtle']){
            const color=token(`color-${name}-bg`);if(color)surfaces[name]=compose(color,page);
          }
          const add=(tokenPath,variant,channels,scope,backdrop)=>{
            const background=compose(channels.background,backdrop);
            const foreground=compose(channels.foreground,background);
            const contrast=ratio(foreground,background),required=4.5;
            records.push({tokenPath,theme,surfaceContext:scope,foreground:channels.foreground,background:channels.background,compositedBackground:background,contrastRatio:contrast,requiredRatio:required,status:variant.state==='disabled'?'exempt':contrast>=required?'pass':'fail',kind:'text',declaredContext:scope==='page'});
            if(channels.border){const border=compose(channels.border,background);records.push({tokenPath:tokenPath.replace(/-fg$/,'-border'),theme,surfaceContext:scope,foreground:channels.border,background:channels.background,compositedBackground:background,contrastRatio:ratio(border,backdrop),requiredRatio:null,status:'informational',kind:'border',declaredContext:false});}
          };
          for(const intent of ['neutral','neutralInverse','accent','action','danger','success','warning','info'])
          for(const treatment of ['solid','subtle','transparent'])
          for(const prominence of ['low','medium','high']){
            const prior={};
            for(const state of ['default','hover','pressed','focused','selected','disabled']){
              const suffix=`surface-${intent.toLowerCase()}-${treatment}-${prominence}-${state}`;
              const channels={background:token(`color-${suffix}-bg`),foreground:token(`color-${suffix}-fg`),border:token(`color-${suffix}-border`)};
              if(Object.values(channels).some(v=>v===null))throw Error('Missing Surface channels '+suffix);
              prior[state]=channels;
              for(const [scope,backdrop] of Object.entries(surfaces))add(`--${prefix}-color-${suffix}-fg`,{state},channels,scope,backdrop);
            }
            for(const state of ['hover','pressed','focused','selected','disabled'])states.push({theme,intent,treatment,prominence,state,equalToDefault:JSON.stringify(prior[state])===JSON.stringify(prior.default),equalToDisabled:state==='selected'&&JSON.stringify(prior[state])===JSON.stringify(prior.disabled)});
          }
          for(const scope of ['page','canvas','sidebar-default']){
            const ring=token('color-accessibility-focusring-border')??token('color-accessibility-focus-ring-border');
            const backdrop=surfaces[scope];const contrast=ratio(compose(ring,backdrop),backdrop);
            records.push({tokenPath:`--${prefix}-color-accessibility-focusring-border`,theme,surfaceContext:scope,foreground:ring,background:backdrop,compositedBackground:backdrop,contrastRatio:contrast,requiredRatio:3,status:contrast>=3?'pass':'fail',kind:'focus',declaredContext:true});
          }
          if(buttons){
            const button=document.createElement('button');button.className=`${prefix}-button ${prefix}-button--md`;button.dataset.buttonContract='surface';document.body.append(button);
            for(const variant of variants){
              button.dataset.buttonIntent=variant.intent;button.dataset.buttonTreatment=variant.treatment;button.dataset.buttonProminence=variant.prominence;button.dataset.buttonState=variant.state;button.disabled=variant.state==='disabled';
              const computed=getComputedStyle(button);
              const channels={background:parse(computed.backgroundColor),foreground:parse(computed.color)};
              add(`button-${variant.intent}-${variant.treatment}-${variant.prominence}-${variant.state}`,variant,channels,'page',page);
            }
            button.remove();
          }
        }
        return {records,states};
      },{prefix,names,variants:contract.variants,buttons});
    };
    const after=await audit(css);
    await writeFile(resolve(reportDirectory,'runtime-contrast.json'),JSON.stringify(after)+'\n');
    const component=await audit(await readFile(componentStyles,'utf8'),false,true);
    await writeFile(resolve(reportDirectory,'button-contrast.json'),JSON.stringify(component.records.filter(r=>r.tokenPath.startsWith('button-')))+'\n');
    const summary=report=>Object.fromEntries(['pass','fail','exempt','informational'].map(status=>[status,report.records.filter(r=>r.status===status&&r.declaredContext).length]));
    console.log('Runtime contrast after',summary(after));
    if(baseline){
      const source=await readFile(baseline,'utf8');
      const before=await audit(source,!source.includes(`--${prefix}-color-surface-neutral-solid-low-default-bg:`));
      await writeFile(resolve(reportDirectory,'runtime-contrast-before.json'),JSON.stringify(before)+'\n');
      console.log('Runtime contrast before',summary(before));
      await writeFile(resolve(reportDirectory,'runtime-contrast-summary.json'),JSON.stringify({before:summary(before),after:summary(after)},null,2)+'\n');
    }
    const failures=component.records.filter(r=>r.tokenPath.startsWith('button-')&&r.status==='fail');
    console.log('Button contract failures',failures.length);
    assert.equal(summary(after).fail,0,'Mandatory text/focus contrast. See runtime-contrast.json');
    assert.equal(failures.length,0,'See button-contrast.json');
  }
  if(process.env.ALMA_BUILDER_CSS&&reportDirectory){
    const graph=JSON.parse(await readFile(resolve(reportDirectory,'canonical-dependency-graph.json'),'utf8'));
    const builderCss=await readFile(process.env.ALMA_BUILDER_CSS,'utf8');
    await page.setContent(`<style>${builderCss}</style><main id="outer"><section id="inner"><span id="probe"></span></section></main>`);
    const result=await page.evaluate(({graph})=>{
      const tokens=new Map(graph.tokens.map(t=>[t.canonicalPath,t]));
      const byCss=new Map(graph.tokens.map(t=>[t.cssPath,t]));
      const axes=['density','platform','viewport','appearance'];
      const attrs={appearance:'theme',density:'density',platform:'platform',viewport:'viewport'};
      const defaults=Object.fromEntries(axes.map(axis=>[axis,graph.axes[axis].default]));
      const selectedNames=['--alma-color-surface-accent-solid-high-default-bg','--alma-color-surface-accent-transparent-low-default-bg','--alma-color-surface-accent-solid-high-default-fg','--alma-color-role-accent-500','--alma-opacity-alpha-4','--alma-sizing-archetype-card-md-radius','--alma-sizing-archetype-control-md-height','--alma-platform-interaction-mintargetsize','--alma-typography-body-md-fontsize'];
      const probe=document.getElementById('probe'),outer=document.getElementById('outer'),inner=document.getElementById('inner');
      const apply=(el,context)=>{for(const axis of axes)el.dataset[attrs[axis]]=context[axis];};
      const resolve=(id,context,cache)=>{
        if(cache.has(id))return cache.get(id);
        const token=tokens.get(id);if(!token)throw Error(id);
        let value=token.value;for(const axis of axes){const variation=token.variants?.[axis]?.[context[axis]];if(variation!==undefined)value=variation;}
        const expand=value=>{
          if(value&&typeof value==='object'&&typeof value.alias==='string'){
            let result=resolve(value.alias,context,cache);for(const part of value.property??[])result=result[part];return result;
          }
          if(Array.isArray(value))return value.map(expand);
          if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,expand(v)]));
          return value;
        };
        const resolved=expand(value);cache.set(id,resolved);return resolved;
      };
      const parseColor=color=>{
        if(color.startsWith('oklch(')){
          probe.style.color=`rgb(from ${color} r g b / alpha)`;
          color=getComputedStyle(probe).color;
        }
        if(color.startsWith('color(srgb ')){const v=color.slice(11,-1).split(/[ /]+/).map(Number);return [...v.slice(0,3),v[3]??1];}
        if(/^rgba?\(/.test(color)){const v=color.match(/[\d.]+/g).map(Number);return [...v.slice(0,3).map(x=>x/255),v[3]??1];}
        throw Error(color);
      };
      let comparisons=0;
      const verify=(context,selection)=>{
        apply(outer,{appearance:context.appearance==='dark'?'light':'dark',density:context.density==='compact'?'comfortable':'compact',platform:'web',viewport:'mobile'});
        apply(inner,context);
        const cache=new Map();
        for(const token of selection){
          const expected=resolve(token.canonicalPath,context,cache);
          let actual=getComputedStyle(probe).getPropertyValue(token.cssPath).trim(),equal=false;
          if(token.type==='color'){
            probe.style.color=`var(${token.cssPath})`;
            const values=parseColor(getComputedStyle(probe).color);
            const channels=expected.colorSpace==='oklch'
              ? parseColor(`oklch(${expected.components.join(' ')} / ${expected.alpha??1})`)
              : [...expected.components,expected.alpha??1];
            equal=values.every((value,i)=>Math.abs(value-channels[i])<0.0041);
          }else if(token.type==='dimension'||token.type==='duration')equal=actual===`${expected.value}${expected.unit}`;
          else if(typeof expected==='number')equal=Number(actual)===expected;
          else if(typeof expected==='string')equal=actual===expected.trim();
          else if(Array.isArray(expected))equal=actual===expected.map(font=>JSON.stringify(font)).join(', ');
          if(!equal)throw Error(`${token.cssPath} in ${JSON.stringify(context)}: ${actual} != ${JSON.stringify(expected)}`);
          comparisons++;
        }
      };
      verify(defaults,[...tokens.values()]);
      let contexts=0;
      for(const appearance of graph.axes.appearance.contexts)
      for(const density of graph.axes.density.contexts)
      for(const platform of graph.axes.platform.contexts)
      for(const viewport of graph.axes.viewport.contexts){
        verify({appearance,density,platform,viewport},selectedNames.map(name=>byCss.get(name)));
        contexts++;
      }
      return {contexts,comparisons,fullDefaultTokenCount:tokens.size};
    },{graph});
    await writeFile(resolve(reportDirectory,'css-browser-parity.json'),JSON.stringify(result,null,2)+'\n');
    console.log('Builder CSS/DTCG browser parity',result);
  }
  console.log('Browser scope regression passed');
} finally {
  await browser.close();
}
