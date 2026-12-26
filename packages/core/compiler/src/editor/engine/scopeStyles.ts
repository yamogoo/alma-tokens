import {requireParity,semanticFields,validateThemeParity,type SemanticField} from '../themeParity'
import {themeTypography} from '../themeGeometry';
import {generateTypography} from '../domain';
import {colorManifest} from '../runtimeColors';
import {dsPrefix} from '@alma-tokens/tokens/prefix';
import {generateColors,generateColorRoles,type ThemeBuilderConfig} from '../domain';
import {createColorMaterializer} from '../../colorMaterialization';
import {contractCssName} from '../dtcg/css';
import {generateTokenDocument} from '../tokenIo';
import {scopeRegistry,uiThemeConfig,type ScopeStyles} from '../scopeColors';
import {emptyScopes} from '../themeScopes';

// Compile once per UI definition. The instance tree only carries IDs.
export function scopeStyles(config:ThemeBuilderConfig) {
 const primitives=generateColors(config.colors);
 const colors=[...primitives,...generateColorRoles(config.colors,primitives)];
 const scopedRoles = new Set([...Object.keys(config.colors.light?.roles ?? {}), ...Object.keys(config.colors.dark?.roles ?? {})]);
 const scopes=config.themes.default?.scopes??emptyScopes();
 const registry=scopeRegistry(config,colors,scopes);
 const schemas=new Map<string,SemanticField[]>()
 const styles:ScopeStyles={};
 const palette=Object.fromEntries(colors.map(row=>[row.name,row.hex]));
 const variable=(ref:string)=>'--'+dsPrefix+'-color-role-'+ref.replaceAll('/','-');
 const tone=(ref:string)=>'var('+variable(ref)+', '+palette[ref]+')';
 const seeds:Record<string,string>={};
 for(const {name,hex} of colors)seeds[variable(name)]=hex;
 const primitive = (ref:string) => '--' + dsPrefix + '-color-palette-' + ref.replaceAll('/', '-');
 if (scopedRoles.size) for (const token of primitives) seeds[primitive(token.name)] = token.hex;
 for(const def of registry.definitions){
  const vars:Record<string,string>=styles[def.id]={};
  const layers=[{id:'default',geometry:config.themes.default?.geometry},...registry.lineage(def)];
  if(layers.some(layer=>layer.geometry)) {
   const effective=themeTypography(config.typography,layers).effective;
   for (const row of generateTypography(effective)) {
    if (def.domain==='syntax' && row.role!=='code') continue;
    const prefix='--'+dsPrefix+'-typography-'+row.id+'-';
    vars[prefix+'fontfamily']=JSON.stringify(row.fontFamily);
    vars[prefix+'fontweight']=String(row.fontWeight);
    for(const field of ['fontSize','lineHeight','letterSpacing'] as const)
     vars[prefix+field.toLowerCase()]=row[field]+'px';
   }
  }
  if(def.domain==='syntax'){
   for(const [role,{ref}] of Object.entries(registry.values(def)))
    vars['--'+dsPrefix+'-color-extension-'+role.replaceAll('/','-')]=tone(ref);
   continue;
  }
  const {draft,mode}=uiThemeConfig(config,registry,def);
  const doc=generateTokenDocument(draft,false);
  if(config.themes.revision)schemas.set(def.id,semanticFields(doc))
  for (const role of doc.colorRoles) {
   if (scopedRoles.has(role.name.slice(0, role.name.lastIndexOf('/'))))
    vars[variable(role.name)] = 'var(' + primitive(role.sourceRef) + ')';
  }
  const rows=new Map(doc.theme.map(row=>[row.id,row[mode]]));
  const material=createColorMaterializer(doc.theme.map(row=>({id:row.id,light:row.light.colorRef,dark:row.dark.colorRef,lightColorValue:row.light,darkColorValue:row.dark})),[...doc.colors,...doc.colorRoles],doc.foundations,doc.opacity);
  for(const [path,value] of rows) {
   if(!path.startsWith('theme/default/'))continue;
   const name=contractCssName(path,'color');
   const source=value.colorRef;
   const ref=rows.has(source)?'var('+contractCssName(source,'color',draft)+')':palette[source]?tone(source):source;
   const opacity=value.opacityRef?material.resolveOpacityRatio(value.opacityRef):1;
   vars[name]=opacity===1?ref:'rgb(from '+ref+' r g b / calc(alpha * '+opacity+'))';
  }
 }
 if(config.themes.revision)requireParity(validateThemeParity(schemas))
 return {styles,seeds,palette,manifest:colorManifest(config.colors,dsPrefix),builtins:registry.definitions.filter(d=>!scopes.definitions.some(theme=>theme.id===d.id))};
}
