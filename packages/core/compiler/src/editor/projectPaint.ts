import {controlPath} from '../semanticPath'
import type {ThemeBuilderConfig} from './domain'
type Revision=ThemeBuilderConfig['themes']['revision']
import {controlTransition,press} from './componentStyles';
import {assertCssTokenName} from '@alma-tokens/core-tokens/css-scopes';
import type { TransitionProfile } from './projectInteraction';
export interface RuntimeModel {
 transition:TransitionProfile; palettes:Record<string,Record<string,string>>;
 initialTheme?:string; hover:string[]; minimum?:number; followSystem?:boolean;
}

import {activeTargets,inputs,minimum,resolveStates,type Interaction} from './projectInteraction';
import {ALMA_INTERACTION_STATES,type ThemeMode} from './domain';
import {createColorMaterializer,type FiniteRGBA} from '../colorMaterialization';
import {exportAppearances} from './tokenIo';

export function projectPalettes(config:Parameters<typeof exportAppearances>[0],appearanceIds?:string[]){
 const {documents}=exportAppearances(config,{appearanceIds,includeRecipes:false});
 const palettes:RuntimeModel['palettes']={};
 for(const [id,doc] of documents){
  const data=createColorMaterializer(doc.theme.map(t=>({id:t.id,light:t.light.colorRef,dark:t.dark.colorRef,lightColorValue:t.light,darkColorValue:t.dark})),[...doc.colors,...doc.colorRoles],doc.foundations,doc.opacity);
  palettes[id]=paintPalette(data.resolve,doc.appearanceContext.colorMode,config.themes.revision);
 }
 return palettes;
}
export function paintPalette(resolve:(id:string,mode:ThemeMode)=>FiniteRGBA,mode:ThemeMode,revision?:Revision){
 const output:Record<string,string>={};
 function add(key:string,id:string){
   const {r,g,b,a}=resolve(controlPath('theme/default/'+id,revision),mode);
   output[key]='rgb('+[r,g,b].map(v=>Math.round(v*255)).join(' ')+' / '+a+')';
 }
 add('canvas-background','archetypes/canvas/background');
 add('canvas-foreground','archetypes/text/primary/foreground');
 for(const state of ALMA_INTERACTION_STATES)for(const channel of ['background','foreground','border']){
   add(state+'-'+channel,'models/surface/intent/action/treatment/solid/prominence/low/state/'+state+'/'+channel);
 }
 return output;
}
export function runtimeModel(project:Interaction,palettes:RuntimeModel['palettes'],id?:string):RuntimeModel{
 const targets=activeTargets(project,id),target=targets.length===1?targets[0]:undefined;
 const hover=resolveStates(project,'Surface',['hover'],id).shared.length?
   [...new Set(targets.flatMap(t=>inputs(t).filter(d=>d.hover).map(d=>d.device)))]:[];
 const size=target&&minimum(target);
 return {transition:{...project.themeTransition,...target?.overrides.transition},palettes,hover,
   minimum:size&&['px','CSS px'].includes(size.unit)?size.value:undefined};
}

// The component interpolates its own state weights. Changing palette or theme
// progress never changes a weight, its transition list or its start time.
export function projectCss(project:Interaction,id?:string,prefix='alma',revision?:Revision){
 assertCssTokenName(prefix);
 const states=resolveStates(project,'Surface',ALMA_INTERACTION_STATES,id).shared;
 const channels=['background','foreground','border'];
 const space=project.themeTransition.space;
 const sizes=activeTargets(project,id).flatMap(t=>{
   const size=minimum(t);
   if(!size||!['px','CSS px'].includes(size.unit))return [];
   const sharedAxis=activeTargets(project,id).filter(other=>other.context.axis===t.context.axis).length===1;
   const axis=sharedAxis?', [data-alma-project][data-platform="'+t.context.axis+'"]':'';
   return ['[data-alma-project][data-alma-target="'+t.id+'"]'+axis+'{--project-min:'+size.value+'px}'];
 });
 const rules=[
  ...sizes,
  '[data-alma-project] [data-alma-hit]{min-width:var(--project-min);min-height:var(--project-min);display:inline-grid;place-items:center;padding:0}',
  '[data-alma-project] [data-alma-hit]:focus-visible{outline:2px solid currentColor;outline-offset:2px}',
  '@scope ([data-alma-project][data-alma-palette]) to ([data-alma-project], [data-theme]) {',
  '.'+prefix+'-menu,.'+prefix+'-input{border-color:var(--project-default-border)}',
  ':scope{background-color:var(--project-canvas-background);color:var(--project-canvas-foreground)}',
  ':scope:not([data-alma-hover]){--project-can-hover:0%}',
  ':scope[data-alma-hover]{--project-can-hover:100%}',
 ];
 const intent=assertCssTokenName(revision?.intentReplacements?.action??'action')
 const prominence=revision&&!revision.prominence?.enabled?'':'[data-prominence="low"]'
 const node=':is([data-alma-paint="surface"],[data-button-intent="'+intent+'"][data-button-treatment="solid"]'+prominence+':not([data-static-state]))';
 const paints:Record<string,string>={};
 for(const channel of channels)paints[channel]='var(--project-default-'+channel+')';
 const selectors:Record<string,string>={selected:'[aria-pressed=true]',hover:':hover',focused:':focus-visible',pressed:':active',disabled:':is(:disabled,[aria-disabled=true])'};
 const motion:string[]=[];
 for(const [state,selector] of Object.entries(selectors)){
   if(!states.includes(state))continue;
   const weight='--project-weight-'+state;
   rules.unshift('@property '+weight+'{syntax:"<percentage>";inherits:false;initial-value:0%}');
   rules.push(node+':is('+selector+',[data-project-state='+state+']){'+weight+':'+(state==='hover'?'var(--project-can-hover)':'100%')+'}');
   if(state==='hover'||state==='pressed'){
     const timing=state==='pressed'?press:controlTransition;
     motion.push(weight+' var(--project-'+state+'-duration,'+timing.transitionDuration+') var(--project-state-easing,'+timing.transitionTimingFunction+')');
   };
   for(const channel of channels)paints[channel]='color-mix(in '+space+', '+paints[channel]+',var(--project-'+state+'-'+channel+') var('+weight+'))';
 }
 rules.push('@supports (color:color-mix(in oklab,black,white)){'+node+'{background-color:'+paints.background+'!important;color:'+paints.foreground+'!important;border-color:'+paints.border+'!important;--_'+prefix+'-button-border:'+paints.border+';'+
   (motion.length?'transition:'+motion.join(',')+',var(--project-state-transition,outline-offset 0ms)!important;':'')+'}}',
   node+':is(:disabled,[data-motion=reduced],[aria-disabled=true]){--project-hover-duration:0ms;--project-pressed-duration:0ms}',
   node+':focus-visible{outline:2px solid currentColor;outline-offset:2px}',
   '@media(prefers-reduced-motion:reduce){'+node+'{--project-hover-duration:0ms;--project-pressed-duration:0ms}}','}');
 return rules.join('\n');
}
