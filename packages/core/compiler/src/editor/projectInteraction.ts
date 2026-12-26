import {validCurve} from './workbench/motion/rules';
export {validCurve};
import type { ThemeBuilderConfig } from './domain'
import {profiles,presets,createTarget,minimum,platformInputs as inputs,transitionDefaults,type Interaction,type Target} from '@alma-tokens/core-tokens/product'
export {profiles,presets,createTarget,minimum,platformInputs as inputs,transitionDefaults,hmiSize,distanceFactor,deviceInput,
  type Interaction,type Target,type Input,type Device,type Policy,type PresetId,type TransitionProfile} from '@alma-tokens/core-tokens/product'

export const sections = ['Platforms','Accessibility','Appearance','Editor'] as const;
export type SettingsSection = typeof sections[number];
export function initialInteraction(config:ThemeBuilderConfig,legacy=false):Interaction {
  const p=config.platform,axis=config.axes?.selection.platform??p.carrier??'web';
  const id=axis==='hmi'?'kiosk':axis==='mobile'&&(p.target==='ios'||p.target==='android')?p.target:axis;
  const target=createTarget(id);
  const interaction:Interaction={version:1,defaultTargetId:target.id,targets:[target],states:{},channels:{},output:legacy?'Legacy':'Shared',themeTransition:transitionDefaults()};
  if(axis==='hmi')Object.assign(target.context,{device:p.deviceType??'kiosk',distance:p.viewingDistance??'30-50cm',cm:p.customViewingDistanceCm});
  const platform=p.interaction.minTargetSize,size=config.axes?.platform[axis]?.minTargetSize??platform;
  if(platform!==size)interaction.conflict={platform,axis:size};
  if(size!==minimum(target)?.value||legacy&&['ios','android'].includes(id))target.overrides.minimum={value:size,unit:'px'};
  return interaction;
}
export function sizeLabel(target:Target){
  const size=minimum(target);
  return size?size.value+' '+size.unit:'N/A · No coordinate input';
}
export function activeTargets(project:Interaction,id?:string){
  return project.targets.filter(t=>t.enabled&&(!id||t.id===id));
}
export function decide(project:Interaction,target:Target,state:string,owner:string){
  const devices=inputs(target),key=state.toLowerCase();
  const navigation=devices.some(d=>d.navigation&&d.device!=='assistive');
  const required=key==='default'||key==='focused'&&navigation;
  const capable=devices.filter(d=>key==='hover'?(d.device==='mouse'||d.device==='pen')&&d.hover:
    key==='pressed'?d.hold&&d.confirm!==false:key==='focused'?d.navigation||d.device==='touch'||d.device==='mouse'||d.device==='pen':true);
  const rule=target.overrides.states?.[key]??project.states[key];
  const source=target.overrides.states?.[key]?'Target':rule?'Project':'Preset';
  const conditional=capable.length>0&&(capable.every(d=>d.optional)||key==='hover'&&devices.some(d=>d.device==='touch'||d.device==='pen'&&!d.hover));
  const conflict=required&&rule==='off'||!capable.length&&rule==='on';
  const allowed=required||!!capable.length&&rule!=='off';
  const code=required?'required':!capable.length?'unavailable':!allowed?'off':conditional?'conditional':'allowed';
  const reason=required?(key==='default'?'Required base':'Required for navigation'):
    !capable.length?(key==='hover'?'No hovering pointer':key==='pressed'?'No down/up signal':'No focus input'):
    !allowed?'Off by '+source:conditional?'Conditional · '+capable.map(d=>d.device).join(', '):key==='hover'?'Supports hover':'Supported';
  return {targetId:target.id,owner,state,code,source,allowed,required,conditional,reason,conflict};
}
export function resolveStates(project:Interaction|undefined,owner:string,contract:readonly string[],id?:string) {
  const targets=project?activeTargets(project,id):[];
  const decisions=targets.map(target=>({target,rows:contract.map(s=>decide(project!,target,s,owner))}));
  const legacy=!project||project.output==='Legacy';
  const shared=contract.filter((_,i)=>legacy||!!targets.length&&decisions.every(d=>d.rows[i].allowed));
  const all=contract.filter((_,i)=>legacy||decisions.some(d=>d.rows[i].allowed));
  return {shared,all,decisions,extra:all.filter(s=>!shared.includes(s)),inactive:contract.filter(s=>!all.includes(s))};
}
export function channelAllowed(project:Interaction|undefined,channel:string,id?:string,state?:string){
  if(/^border(Low|Medium|High|Separator)$/.test(channel))channel='border';
  if(!project||project.output==='Legacy'||channel==='background')return true;
  return activeTargets(project,id).every(t=>(!state||decide(project,t,state,'channel').allowed)&&
    (t.overrides.channels?.[channel]??project.channels[channel])!=='off');
}
export function problems(project:Interaction){
  const issues:string[]=[];
  if(project.runtime!==undefined && !['Tauri 2','Web'].includes(project.runtime))issues.push('Unknown runtime target');
  if(!activeTargets(project).length)issues.push('Enable at least one platform.');
  if(!activeTargets(project,project.defaultTargetId).length)issues.push('Choose an enabled primary target.');
  if(project.conflict)issues.push('Choose which minimum target size to keep.');
  if(project.output==='Targeted'&&!project.outputIds?.some(id=>activeTargets(project,id).length))issues.push('Select an output target.');
  const ids=new Set<string>();
  for(const t of project.targets){
    if(!/^[a-z0-9][a-z0-9_-]*$/i.test(t.id)||t.id==='shared'||ids.has(t.id))issues.push('Invalid or duplicate target ID '+t.id);
    ids.add(t.id);
    if(t.os!==undefined && !['macOS','Windows','Linux','iOS','Android'].includes(t.os))issues.push('Unknown operating system');
    if(!t.name.trim())issues.push('Name the platform '+t.id);
    if(t.preset.version!==1||!Object.hasOwn(presets,t.preset.id))issues.push(t.name+' · Unknown preset version');
    if(!t.enabled)continue;
    if(!inputs(t).length)issues.push(t.name+' · Add an input device');
    if(t.context.distance==='custom'&&!(Number(t.context.cm)>=20))issues.push(t.name+' · Enter a distance of at least 20 cm');
    const size=minimum(t);
    if(size&&(!Number.isFinite(size.value)||size.value<=0||Math.abs(size.value*100-Math.round(size.value*100))>1e-6||!['px','CSS px','pt','dp','mm'].includes(size.unit)))issues.push(t.name+' · Invalid minimum size. Use up to two decimal places.');
    for(const key of new Set([...Object.keys(project.states),...Object.keys(t.overrides.states??{})])){
      const decision=decide(project,t,key,'Project');
      if(decision.conflict)issues.push(t.name+' · '+key+' · '+decision.reason+' · Reset '+decision.source+' rule');
    }
  }
  for(const p of [project.themeTransition,...activeTargets(project).map(t=>t.overrides.transition)])if(p&&(!Number.isFinite(p.duration)||p.duration<0||!validCurve(p.easing)))issues.push('Check theme duration and easing.');
  return issues;
}
export function validateInteraction(project:Interaction){
  if(!project||project.version!==1)throw Error('Unsupported project interaction version. Original config preserved.');
  if(project.runtime!==undefined && !['Tauri 2','Web'].includes(project.runtime))throw Error('Unknown runtime target');
  if(!Array.isArray(project.targets)||!project.states||!project.channels||!project.themeTransition||
    !['Legacy','Targeted','Shared'].includes(project.output))throw Error('Invalid project interaction settings');
  if(!['oklab','srgb'].includes(project.themeTransition.space)||!['Instant','Blend'].includes(project.themeTransition.mode)||!Array.isArray(project.themeTransition.channels))throw Error('Unsupported theme transition profile');
  if(project.targets.length===0||!activeTargets(project,project.defaultTargetId).length||new Set(project.targets.map(t=>t.id)).size!==project.targets.length)throw Error('Check target IDs and primary platform');
  for(const t of project.targets){
    if(t.os!==undefined && !['macOS','Windows','Linux','iOS','Android'].includes(t.os))throw Error('Unknown operating system');
    if(!t.preset||!Object.hasOwn(presets,t.preset.id)||t.preset.version!==1)throw Error(t.name+' · Unsupported interaction preset version');
    if(!t.context||!t.overrides||!profiles.includes(t.profile)||!['desktop','mobile','web','hmi'].includes(t.context.axis)||
      !/^[a-z0-9][a-z0-9_-]*$/i.test(t.id)||t.id==='shared'||typeof t.name!=='string'||typeof t.enabled!=='boolean'||
      !Array.isArray(inputs(t))||!inputs(t).every(i=>['mouse','touch','pen','keyboard','dpad','rotary','assistive'].includes(i.device)))
      throw Error('Invalid platform binding for '+t.id);
    const size=t.overrides.minimum;
    if(size&&(!Number.isFinite(size.value)||size.value<=0||!['px','CSS px','pt','dp','mm'].includes(size.unit)))throw Error(t.name+' · Invalid minimum size');
    for(const values of [t.overrides.cells,t.overrides.opacity])for(const [path,pair] of Object.entries(values??{})){
      if(!(path.startsWith('theme/')||path.startsWith('themes/extends/'))||!pair||Object.values(pair).some(v=>typeof v!=='string'))throw Error('Invalid target binding '+path);
    }
  }
}

// Derive legacy platform tokens in the working copy only. The document keeps
// the original axes and scalar, including values that predate project settings.
export function projectContext(config:ThemeBuilderConfig,id?:string){
  const project=config.settings?.interaction;
  if(project&&id&&!activeTargets(project,id).length)throw Error('Unknown preview target '+id);
  if(!project||project.output==='Legacy')return;
  const targets=activeTargets(project,id);
  const primary=targets.find(t=>t.id===project.defaultTargetId)??(targets.length===1?targets[0]:undefined);
  if(id){project.targets=targets;project.defaultTargetId=id;}
  for(const t of targets){
    const size=minimum(t);
    if(!size||!['px','CSS px'].includes(size.unit))continue;
    if(config.axes&&(t===primary||targets.filter(other=>other.context.axis===t.context.axis).length===1))
      config.axes.platform[t.context.axis].minTargetSize=size.value;
    if(t===primary)config.platform.interaction.minTargetSize=size.value;
  }
  if(config.axes&&primary)config.axes.selection.platform=primary.context.axis;
  if(!primary||targets.length!==1)return;
  if(primary.context.axis==='hmi'){
    config.platform.deviceType=primary.context.device;
    config.platform.viewingDistance=primary.context.distance;
    config.platform.customViewingDistanceCm=primary.context.cm;
  }
  for(const [path,values] of Object.entries(primary.overrides.cells??{})){
    if(path.includes('/effect/')||path.endsWith('/effect'))continue;
    const overrides=config.themes.stateOverrides??={};
    const item=overrides[path]??={light:'',dark:'',lightOrigin:'auto',darkOrigin:'auto'};
    for(const mode of ['light','dark'] as const)if(values[mode]){
      item[mode]=values[mode];item[`${mode}Origin`]='user';
    }
  }
  for(const [path,pair] of Object.entries(primary.overrides.opacity??{})){
    const record=config.themes.transparency.overrides[path]??={};
    Object.assign(record,pair);
  }
}
