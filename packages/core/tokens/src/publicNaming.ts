/** Public terminology for typed canonical token identities. Shared by all exporters. */
export const PUBLIC_NAMING_VERSION = '3.1.0';
export type PublicTokenCategory = 'color'|'sizing'|'opacity'|'typography'|'motion'|'elevation'|'zindex'|'platform'|'effect';
export type PublicTokenFamily = 'foundation'|'palette'|'role'|'metaColor'|'appearance'|'productColor'|'geometry'|'composition'|'typography'|'weight'|'typographyConfig'|'opacity'|'platform'|'extension'|'effect';
export interface PublicTokenMetadata {
 id:string; family:PublicTokenFamily; category:PublicTokenCategory; owner:string; property:string;
 product?:string; semanticRole?:string[]; archetype?:string; component?:string;
 intent?:string; treatment?:string; prominence?:string; state?:string; polarity?:string; mode?:string; size?:string;
}
export interface PublicNamingOptions { prefix:string; productPrefixes?:Record<string,string> }
type NamingFailure=(code:string,id:string,message:string,correction:string)=>never;
const defaultFailure:NamingFailure=(code,id,message,correction)=>{throw new Error(`${code}: ${id}: ${message} ${correction}`);};
const channels:Record<string,string>={background:'bg',foreground:'fg',border:'border',borderLow:'border-low',borderMedium:'border-medium',borderHigh:'border-high',borderSeparator:'border-separator',icon:'icon'};
export function publicColorChannel(property:string):string|undefined { return Object.hasOwn(channels,property)?channels[property]:undefined; }
/** Terms are whole identifiers: paddingInline and paddingLeft remain distinct. */
export function segment(value:string,id:string,fail: NamingFailure):string {
 const result=value.toLowerCase();
 if(!/^[a-z0-9][a-z0-9_-]*$/.test(result))fail('invalid-name',id,`Invalid public segment ${JSON.stringify(value)}.`,'Use letters, digits, hyphens or underscores; supply explicit metadata for opaque names.');
 return result;
}
export function publicName(m:PublicTokenMetadata,options:PublicNamingOptions,fail: NamingFailure=defaultFailure):string {
 const prefix=options.productPrefixes?.[m.product??'']??options.prefix;
 const namespace=[segment(prefix,m.id,fail),...(m.product&&!options.productPrefixes?.[m.product]?['products',segment(m.product,m.id,fail)]:[])];
 const variants=[m.intent,m.treatment,m.prominence,m.state,m.polarity,m.mode].filter((v):v is string=>v!==undefined);
 let local:string[];
 switch(m.family){
 case 'palette':local=['color','palette',...(m.semanticRole??[]).map(role=>role==='violete'?'violet':role),m.property];break;
 case 'metaColor':local=['color','meta',m.property];break;
 case 'role':local=['color','role',...(m.semanticRole??[]),m.property];break;
 case 'foundation':{const roles=m.semanticRole??[];local=m.category==='opacity'?['opacity','alpha',...(roles[0]==='alpha'?roles.slice(1):roles)]:m.category==='sizing'?['sizing',...roles.map(role=>role==='scale'||role==='sizing'?'size':role)]:[m.category,...(roles[0]?.toLowerCase()===m.category?roles.slice(1):roles)];break;}
 case 'weight':local=['typography','weight',m.property];break;
 case 'typography':local=['typography',...(m.semanticRole??[]),m.property];break;
 case 'typographyConfig':
  local=m.semanticRole?.[0]==='fontFace'?['typography',m.property,'fontfamily']:['typography','base',m.property==='baseSize'?'size':m.property];break;
 case 'platform':local=['platform',...(m.semanticRole??[]),m.property];break;
 case 'opacity':local=['opacity',...(m.semanticRole??[]),m.property];break;
 case 'effect':local=['effect',...(m.semanticRole??[]),m.property];break;
 case 'extension':local=['color','extension',...(m.semanticRole??[]),...variants,m.property];break;
 case 'productColor':local=['color',m.owner,...(m.semanticRole??[]),...variants,m.property];break;
 case 'geometry':case 'composition':
  if(m.category!=='color'){local=['sizing',...(m.family==='composition'?['composition']:m.archetype?['archetype']:[]),(m.archetype==='item'?'listitem':m.archetype)??m.component??m.owner,...(m.semanticRole??[]),...(m.size?[m.size]:[]),m.property];break;}
  // Composition identities stay distinct even when aliased to the same archetype.
  local=['color','composition',m.owner,...(m.semanticRole??[]),...variants,publicColorChannel(m.property)??m.property];break;
 case 'appearance':{
  const channel=publicColorChannel(m.property);if(!channel)fail('unknown-channel',m.id,`Unknown appearance channel ${m.property}.`,'Declare a supported semantic color channel.');
  local=['color',m.component??m.archetype??m.owner,...(m.semanticRole??[]),...variants,channel];break;
 }
 default: return fail('unknown-family',m.id,'Unknown naming family.','Classify the token with the source registry reader.');
 }
 return [...namespace,...local.map(part=>segment(part,m.id,fail))].join('.');
}

/** DTCG $root is a serialization marker, not a public CSS segment. */
export function publicCssName(path:string):string {return "--"+path.replace(/\.\$root$/,"").replaceAll(".","-");}
