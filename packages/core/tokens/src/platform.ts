import type {Platform as PlatformModeId,Density} from './product.ts'
type ThemeMode='light'|'dark'
export type PlatformId = "web" | "desktop" | "android" | "ios";
export type CarrierId = "desktop" | "mobile" | "hmi";
export type HmiDeviceType = "watch" | "kiosk" | "automotive" | "tv";
export type ViewingDistance =
  | "30-50cm"
  | "50-80cm"
  | "1-1.5m"
  | "2-3m"
  | "3m+"
  | "custom";
export const profiles = ['Pointer + Keyboard','Touch','Hybrid','Keyboard / D-pad','Rotary + Confirm','Custom'] as const;
type Profile = typeof profiles[number];
export type Device = 'mouse'|'pen'|'touch'|'keyboard'|'dpad'|'rotary'|'assistive';
export interface Input {
  device: Device;
  optional?: boolean;
  hover?: boolean;
  precision?: 'fine'|'coarse';
  navigation?: 'sequential'|'directional';
  hold?: boolean;
  confirm?: boolean;
}
export type Policy = Record<string,'on'|'off'>;
type Unit = 'px'|'CSS px'|'pt'|'dp'|'mm';
interface Binding {axis:PlatformModeId;carrier:CarrierId;platform:PlatformId;device?:HmiDeviceType;distance?:ViewingDistance;cm?:number}
interface Preset {name:string;profile:Profile;context:Binding;size:number;unit:Unit}
const mobile:Binding={axis:'mobile',carrier:'mobile',platform:'web'};
const hmi:Binding={axis:'hmi',carrier:'hmi',platform:'web',device:'kiosk',distance:'30-50cm'};
const web:Binding={axis:'web',carrier:'desktop',platform:'web'};
export const presets = {
  desktop:{name:'Desktop',profile:'Pointer + Keyboard',context:{axis:'desktop',carrier:'desktop',platform:'desktop'},size:32,unit:'px'},
  web:{name:'Web · Adaptive',profile:'Hybrid',context:web,size:44,unit:'CSS px'},
  mobile:{name:'Mobile · Touch',profile:'Touch',context:mobile,size:44,unit:'px'},
  ios:{name:'iOS / iPadOS',profile:'Touch',context:{...mobile,platform:'ios'},size:44,unit:'pt'},
  android:{name:'Android',profile:'Touch',context:{...mobile,platform:'android'},size:48,unit:'dp'},
  kiosk:{name:'HMI · Touch',profile:'Touch',context:hmi,size:56,unit:'px'},
  rotary:{name:'HMI · Rotary + Confirm',profile:'Rotary + Confirm',context:hmi,size:56,unit:'px'},
  custom:{name:'Custom',profile:'Custom',context:web,size:44,unit:'CSS px'},
} satisfies Record<string,Preset>;
export type PresetId=keyof typeof presets;
export interface TransitionProfile {
  mode:'Instant'|'Blend'; duration:number; easing:string; space:'oklab'|'srgb';
  durationRef?:string; channels:string[]; local:boolean; system:boolean;
}
export function transitionDefaults():TransitionProfile {
  return {mode:'Instant',duration:280,easing:'ease-in-out',space:'oklab',channels:['Background','Text & Icons','Borders'],local:true,system:false};
}
export interface Target {
  os?: 'macOS'|'Windows'|'Linux'|'iOS'|'Android';
  id:string;name:string;enabled:boolean;preset:{id:PresetId;version:number};
  context:Binding;profile:Profile;
  overrides:{
    inputs?:Input[];minimum?:{value:number;unit:Unit};states?:Policy;channels?:Policy;
    transition?:Pick<TransitionProfile,'mode'|'duration'|'easing'>;
    cells?:Record<string,Partial<Record<ThemeMode,string>>>;
    opacity?:Record<string,Partial<Record<ThemeMode,string>>>;
  };
}
export interface Interaction {
  runtime?: 'Tauri 2'|'Web';
  version:1;defaultTargetId:string;targets:Target[];states:Policy;channels:Policy;
  output:'Shared'|'Targeted'|'Legacy';outputIds?:string[];themeTransition:TransitionProfile;
  conflict?:{platform:number;axis:number};
}
export function createTarget(id:PresetId,key:string=id):Target {
  const preset=presets[id];
  return {id:key,name:preset.name,enabled:true,preset:{id,version:1},profile:preset.profile,context:{...preset.context},overrides:{}};
}
export function deviceInput(device:Device):Input {
  if(device==='mouse'||device==='pen')return {device,hover:device==='mouse',precision:'fine',hold:true};
  if(device==='touch')return {device,precision:'coarse',hold:true};
  return {device,navigation:device==='keyboard'||device==='assistive'?'sequential':'directional',hold:device!=='assistive',confirm:true};
}
const profileDevices:Record<Profile,Device[]>={
  'Pointer + Keyboard':['mouse','keyboard'],Touch:['touch','assistive'],Hybrid:['touch','mouse','keyboard'],
  'Keyboard / D-pad':['keyboard','dpad'],'Rotary + Confirm':['rotary'],Custom:[],
};
export function platformInputs(target:Target):Input[] {
  return target.overrides.inputs??profileDevices[target.profile].map(deviceInput);
}
export function minimum(target:Target) {
  if(!platformInputs(target).some(i=>['mouse','touch','pen'].includes(i.device)))return;
  if(target.overrides.minimum)return target.overrides.minimum;
  const {device,distance,cm}=target.context;
  const preset=presets[target.preset.id];
  if(target.context.axis!=='hmi'){
    const touch=platformInputs(target).some(i=>i.device==='touch');
    const value=touch&&preset.unit==='px'?Math.max(preset.size,presets.mobile.size):preset.size;
    return {value,unit:preset.unit};
  }
  return {value:hmiSize(device??'kiosk',distance??'30-50cm',cm),unit:'px' as const};
}
export function distanceFactor(distance:ViewingDistance,cm=100) {
  return distance==='custom'?Math.min(1.6,Math.max(.9,Math.sqrt(Math.max(20,cm)/50))):
    {'30-50cm':1,'50-80cm':1.0625,'1-1.5m':1.125,'2-3m':1.25,'3m+':1.4}[distance];
}
export function hmiSize(device:HmiDeviceType,distance:ViewingDistance,cm?:number){
  return Math.max(48,Math.round(({watch:44,kiosk:48,automotive:56,tv:64})[device]*distanceFactor(distance,cm)));
}

export type PlatformCapabilities = Record<Device|'hover',boolean>
export interface PlatformContext {
  name:PlatformModeId
  capabilities?:Partial<PlatformCapabilities>
  interaction?:{minTargetSize?:number}
  /** Canonical dot paths. Per-density values take precedence over the common binding. */
  geometry?:Record<string,{reference?:string;density?:Partial<Record<Density,string>>}>
}
export type PlatformPreviewContext=PlatformContext
export interface PlatformProfile {
  id:PlatformModeId
  version:number
  extends?:'web'
  target:Target
}
export interface ResolvedPlatformContext {
  readonly profileId:PlatformModeId
  readonly profileVersion:number
  readonly capabilities:Readonly<PlatformCapabilities>
  readonly interaction:Readonly<{minTargetSize?:number}>
  readonly geometry:Readonly<Record<string,Readonly<Record<Density,Readonly<{reference?:string;value:number}>>>>>
  readonly provenance:Readonly<Record<string,string>>
}
export const platformDevices=['mouse','pen','touch','keyboard','dpad','rotary','assistive'] as const
export function platformProfile(id:PlatformModeId,version:number):PlatformProfile {
  if(!['web','desktop','mobile','hmi'].includes(id))throw Error('Unknown platform '+id)
  return {id,version,...(id==='web'?{}:{extends:'web'}),target:createTarget(id==='hmi'?'kiosk':id)}
}
function known(value:unknown,keys:string[],scope:string) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid '+scope)
  for(const key of Object.keys(value))if(!keys.includes(key))throw Error('Unsupported '+scope+'.'+key)
}
export function platformTarget(profile:PlatformProfile,context:PlatformContext) {
  known(context,['name','capabilities','interaction','geometry'],'platform')
  if(context.name!==profile.id)throw Error('Incompatible platform profile')
  const devices=platformInputs(profile.target)
  const local=context.capabilities??{}
  known(local,[...platformDevices,'hover'],'capabilities')
  const provenance:Record<string,string>={}
  for(const [key,value] of Object.entries(local))if(typeof value!=='boolean')throw Error('Invalid capability '+key)
  const effective=platformDevices.flatMap(device=>{
    provenance['capabilities.'+device]=local[device]===undefined?'profile':'product'
    const inherited=devices.find(d=>d.device===device)
    if(!(local[device]??!!inherited))return []
    const input={...inherited??deviceInput(device)}
    if((device==='mouse'||device==='pen')&&local.hover!==undefined)input.hover=local.hover
    return [input]
  })
  if(!effective.length)throw Error('Enable at least one input device')
  if(local.hover&&!effective.some(d=>d.hover))throw Error('Hover requires a pointing device')
  const capabilities=Object.fromEntries(platformDevices.map(key=>[key,effective.some(d=>d.device===key)])) as PlatformCapabilities
  capabilities.hover=effective.some(d=>d.hover)
  provenance['capabilities.hover']=local.hover===undefined?'profile':'product'
  const target={...profile.target,overrides:{...profile.target.overrides,inputs:effective}}
  known(context.interaction??{},['minTargetSize'],'interaction')
  const size=context.interaction?.minTargetSize
  if(size!==undefined){
    if(!Number.isFinite(size)||size<=0)throw Error('Invalid minimum target size')
    target.overrides.minimum={value:size,unit:'px'}
  }
  const minTargetSize=minimum(target)?.value
  provenance['interaction.minTargetSize']=size===undefined?'profile':'product'
  const geometry=context.geometry??{}
  if(typeof geometry!=='object'||Array.isArray(geometry))throw Error('Invalid platform geometry')
  for(const [path,entry] of Object.entries(geometry)){
    known(entry,['reference','density'],path)
    known(entry.density??{},['default','compact','comfortable'],path)
    if(!/^[a-zA-Z][\w-]*(\.[\w-]+)+$/.test(path))throw Error('Invalid geometry path '+path)
    const refs=[entry.reference,...Object.values(entry.density??{})].filter(ref=>ref!==undefined)
    if(!refs.length || refs.some(ref=>typeof ref!=='string'||!/^\w[\w-]*(\.[\w-]+)+$/.test(ref)))throw Error('Invalid reference for '+path)
  }
  return {target,capabilities,interaction:{minTargetSize},provenance}
}
