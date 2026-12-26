import type { Definition, Values } from '../product/contracts/model';

export const signals = ['pressed','focused','hover','selected','toggled'] as const;
export type Signal = typeof signals[number];
export const titles: Record<Signal,string> = {pressed:'Pressed',focused:'Focused',hover:'Hover',selected:'Selected',toggled:'Toggled on'};
export const channels = {scale:'Scale',x:'Move X',y:'Move Y',rotate:'Rotate',opacity:'Opacity'};
export const units = {scale:'',x:'px',y:'px',rotate:'°',opacity:'×'};
export const targets = {visual:'Visual', leading:'Icon · Leading', trailing:'Icon · Trailing', label:'Label'};
export type Channel = keyof typeof channels;
export type Target = keyof typeof targets;
export type Transition = { durationMs:number; token?:string; easing:string };
export interface MotionRule {
 id:string;
 when:Signal;
 target:Target;
 /** Stable button part, relative to the definition instance. */
 part?:string;
 variant?:Record<string,string>;
 channel:Channel;
 value:number;
 origin:'center'|'left'|'right'|'top'|'bottom';
 enter:Transition;
 exit:Transition;
 reducedMotion:'suppress-spatial';
 disabled?:boolean;
}
export type Durations = Record<string,number>;
export type Playback = {pin?:Signal|'disabled'; slow?:boolean; reduced?:boolean; highlight?:Target; pick?:boolean};
export type Status = {active:Signal[]; reduced:boolean; winners:MotionRule[]; changes:string[]};
export const curves = ['ease-out','ease-in','ease','ease-in-out','linear'];
export const neutral = (key:Channel)=>key==='scale'||key==='opacity'?1:0;
export const initial = (key:Channel)=>({scale:.93,x:1,y:1,rotate:5,opacity:.7})[key];
export function feedback(when:Signal='pressed',target:Target='visual',channel:Channel='scale'):MotionRule {
 return {id:crypto.randomUUID(),when,target,channel,value:initial(channel),origin:'center',
  enter:{durationMs:80,easing:'ease-out'},exit:{durationMs:140,easing:'ease-out'},reducedMotion:'suppress-spatial'};
}
export function parseAmount(text:string, key:Channel) {
 const input=text.trim().replace(',','.');
 const percent=input.endsWith('%') && (key==='scale'||key==='opacity');
 const value=percent?input.slice(0,-1):input;
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))return;
 const n=Number(value)/(percent?100:1);
 if(!Number.isFinite(n)||key==='scale'&&n<=0||key==='opacity'&&(n<0||n>1))return;
 return n;
}
export function validCurve(value:string) {
 if(curves.includes(value))return true;
 const points=/^cubic-bezier\(([-+., \d]+)\)$/.exec(value)?.[1].split(',').map(v=>parseAmount(v,'x'));
 return !!points && points.length===4 && points.every((v,i)=>v!==undefined && (i%2 || (v>=0&&v<=1)));
}
export function checkRules(rules:MotionRule[], durations?:Durations):string {
 const ids=new Set<string>();
 for(const r of rules){
  if(!r || typeof r.id!=="string" || !/^[\w-]+$/.test(r.id) || ids.has(r.id))return 'Each rule needs a unique ID';
  ids.add(r.id);
  if(r.disabled!==undefined && typeof r.disabled!=='boolean' ||
   r.variant!==undefined && (!r.variant || typeof r.variant!=='object'||Array.isArray(r.variant)||Object.entries(r.variant).some(([key,v])=>key!=='size'||typeof v!=='string'||!v)))return 'Invalid motion condition';
  if((r.part!==undefined && (typeof r.part!=='string'||!r.part))||typeof r.target!=='string'||typeof r.channel!=='string'||!signals.includes(r.when)||!Object.hasOwn(targets,r.target)||!Object.hasOwn(channels,r.channel)
   || !['left','right','top','bottom','center'].includes(r.origin) || r.reducedMotion!=='suppress-spatial'
   || !Number.isFinite(r.value) || r.channel==='scale'&&r.value<=0 || r.channel==='opacity'&&(r.value<0||r.value>1))return 'Invalid motion target or effect';
  for(const t of [r.enter,r.exit]){
   if(!t||typeof t.easing!=='string'||(t.token!==undefined&&(typeof t.token!=='string'||!t.token))||!Number.isFinite(t.durationMs)||t.durationMs<0||!validCurve(t.easing))return 'Use non-negative milliseconds and a valid curve';
   if(t.token && durations && !Object.hasOwn(durations,t.token))return 'Missing '+t.token+' · choose another duration or use ms';
  }
  if(r.disabled)continue;
  for(const other of rules){
   if(!other||other===r||other.disabled||r.when!==other.when||r.channel!==other.channel||r.target!==other.target||
      (r.part??'root')!==(other.part??'root'))continue;
   if(Object.entries(r.variant??{}).every(([k,v])=>other.variant?.[k]===undefined||other.variant[k]===v))
    return titles[r.when]+' already sets '+targets[r.target]+' · '+channels[r.channel]+'. Change the channel or disable the other rule.';
  }
 }
 return '';
}
export function effective(defs:Record<string,Definition>,def:Definition, part='root') {
 const source=def.inheritedApi && part==='root'?defs[def.inheritedApi]:undefined;
 const merged=new Map<string,MotionRule>();
 for(const d of [source,def])for(const rule of d?.motion??[])if((rule.part??'root')===part)merged.set(rule.id,rule);
 return [...merged.values()];
}
export function winners(rules:MotionRule[],active:Signal[],props:Values,reduced:boolean) {
 const result=new Map<string,MotionRule>();
 for(const r of rules) {
  if(r.disabled || !active.includes(r.when) || reduced&&r.channel!=='opacity' ||
   Object.entries(r.variant??{}).some(([key,value])=>String(props[key])!==value))continue;
  const key=r.target+'.'+r.channel;
  const prev=result.get(key);
  if(!prev||signals.indexOf(prev.when)>signals.indexOf(r.when))result.set(key,r);
 }
 return result;
}
export function transition(prev:MotionRule|undefined,next:MotionRule|undefined,active:Signal[]) {
 return prev&&!active.includes(prev.when)?prev.exit:next?.enter??prev?.exit;
}
export function durationTokens(rows:readonly {name:string;value:number;kind?:string}[]):Durations{
 return Object.fromEntries(rows.filter(t=>t.kind==='motionDuration'||t.name.startsWith('motion/duration/')).map(t=>[t.name,t.value]));
}
