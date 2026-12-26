import {channelInventory} from '../namedChannels'
import {typographyRoles} from '@alma-tokens/typography'
import {surfaceContracts} from '../surfaceContract'
import {borderContracts} from '../borderPattern'
import { ownedType } from './typeOwnership';
import { projectContext } from '../projectInteraction';
import {hasAuthoredEffects} from '../metaEffects';
import {isMetaColor,metaColorRoot,validMetaName} from '../metaColors';
import {backgroundCollection} from '../backgroundLayers';
import {hexToOklchColor, type OklchColorValue} from '@alma-tokens/colors';
import {getAlmaFoundationProfile} from '@alma-tokens/foundations';
import {exportAppearances,type AppearanceExportOptions} from '../tokenIo';
import {ALMA_MODULES_ROOT,ALMA_EXTENDED_ROOT,generateTypography,generateThemeContract,type ThemeBuilderConfig,type ColorToken,type ColorRoleToken} from '../domain';
import {createThemeAxes,resolveThemeAxes,normalizeThemeAppearances} from '../themeAxes';
import {CONCRETE_COMPONENTS,THEME_ARCHETYPES,COMPONENT_ARCHETYPES,COLOR_MODELS,productAppearancePath} from '../tokenArchitecture';
import {canonicalSemanticPath,SIZE_OWNERS} from '../../semanticPath';
import {assertFiniteData,createColorMaterializer,finiteHexColor,type FiniteRGBA} from '../../colorMaterialization';
import {alias,dimension,fail,type SourceToken,type TokenMetadata,type Registry,type TokenType} from './types';

const knownOwners=new Set<string>(["controlSurface","cardSurface","dialog","handle","notification",...SIZE_OWNERS,...THEME_ARCHETYPES,...COMPONENT_ARCHETYPES,...COLOR_MODELS]);
const axisWords=new Set(['intent','treatment','prominence','state','size','polarity','density','mode']);
const colorChannels=new Set(['background','foreground','border','borderLow','borderMedium','borderHigh','borderSeparator','icon']);
const foundationKinds:Record<string,{category:TokenMetadata['category'];type:TokenType;role?:string}>={blur:{category:'effect',type:'dimension'},spacing:{category:'sizing',type:'dimension'},sizing:{category:'sizing',type:'dimension',role:'scale'},radius:{category:'sizing',type:'dimension'},strokeWidth:{category:'sizing',type:'dimension'},breakpoint:{category:'sizing',type:'dimension'},container:{category:'sizing',type:'dimension'},opacity:{category:'opacity',type:'number'},alpha:{category:'opacity',type:'number',role:'alpha'},zIndex:{category:'zindex',type:'number'},'z-index':{category:'zindex',type:'number'},elevation:{category:'sizing',type:'dimension'},motion:{category:'motion',type:'duration'}};

export function foundationMetadata(name:string,kind:string):{metadata:TokenMetadata;type:TokenType}{
 const spec=foundationKinds[kind];if(!spec)fail('foundation-kind',name,`Unsupported Foundation kind ${kind}.`,'Declare its semantic unit and DTCG type.');
 const role=name.split('/');if(spec.role==='scale')role[0]='scale';if(kind==='opacity')role.shift();if(spec.role==='alpha')role[0]='alpha';
 return {metadata:{id:name,sourcePath:name,owner:'alma',family:'foundation',category:spec.category,property:role.at(-1)!,layer:'primitive',semanticRole:role,provenance:'generateTokenDocument'},type:spec.type};
}
export function extensionMetadata(id:string):TokenMetadata{
 const p=id.split('/');
 return {id,sourcePath:id,owner:p[2]!,family:'extension',category:'color',property:p.at(-1)!,layer:'semantic',semanticRole:p.slice(2,-1),provenance:'generateTokenDocument'};
}

/** Source-family adapters are the only legacy grammar boundary. Naming consumes their metadata. */
export function contractMetadata(id:string,category:'color'|'sizing',config:Pick<ThemeBuilderConfig,'products'>):TokenMetadata {
 // Keep the public CSS family consumed by Code while retaining the module source path.
 if (category === 'color' && id.startsWith(ALMA_MODULES_ROOT+'/code/'))
  return {...extensionMetadata(id), provenance:'themes.modules.code'};
 if (id.startsWith(ALMA_EXTENDED_ROOT+'/'))return extensionMetadata(id);
 if (category === 'color' && isMetaColor(id) && validMetaName(id.slice(metaColorRoot.length))) {
  return {id, sourcePath:id, owner:'meta', family:'metaColor', category, layer:'semantic',
   property:id.slice(metaColorRoot.length), provenance:'themes.default.meta.color'};
 }
 const sourcePath=id,parts=canonicalSemanticPath(id).split('/');
 if(parts[0]==='theme'&&parts[2]==='color')parts.splice(2,1);
 if(parts[0]==='theme'&&parts[2]==='geometry')parts.splice(2,1);
 if(parts[2]==='archetype')parts[2]='archetypes';
 const product=parts[1]!=='default'?config.products.find(p=>p.slug===parts[1]):undefined;
 if(parts[1]!=='default'&&!product)fail('unknown-product',id,'Undeclared product owner.','Declare the Product namespace in the source configuration.');
 let kind=parts[2],owner=parts[3],tail=parts.slice(4);
 if(!['archetypes','models','control','primitive','composed'].includes(kind??'')){
  if(product&&CONCRETE_COMPONENTS.some(c=>c.id===kind)){owner=kind;kind='control';tail=parts.slice(3);}
  else return fail('unknown-contract',id,'Unrecognized contract grammar.','Provide explicit owner/category metadata; do not infer from arbitrary paths.');
 }
 const concrete=CONCRETE_COMPONENTS.find(c=>c.id===owner);
 const declaredProduct=product&&(category==='sizing'?(product.components??[]).some(t=>canonicalSemanticPath(`component/${product.slug}/${t.id.replace(/^component\/[^/]+\//,'')}`)===canonicalSemanticPath(id)):product.tokens.some(t=>canonicalSemanticPath(`theme/${product.slug}/${productAppearancePath(t.path)}`)===canonicalSemanticPath(id)));
 const archetype=kind==='archetypes'||kind==='models';
 if(archetype&&!knownOwners.has(owner)&&!declaredProduct)fail('unknown-owner',id,`Unknown archetype ${owner}.`,'Register semantic ownership before exporting.');
 if(!archetype&&kind!=='composed'&&!concrete&&!declaredProduct)fail('unknown-owner',id,`Unknown concrete contract ${owner}.`,'Declare the optional component contract.');
 // A primitive (Icon) and a composed surface (icon) can share an owner name.
 const composition=kind==='composed'&&concrete?.category!=='composed'&&!declaredProduct;
 const terminalSize=category==='sizing'&&owner==='view'&&tail.at(-2)==='size';
 const property=terminalSize?tail[0]!:tail.at(-1)!;tail=terminalSize?tail.slice(1):tail.slice(0,-1);
 const axes:Record<string,string>={},roles:string[]=[];
 for(let i=0;i<tail.length;i++){
  const word=tail[i]==='prominense'?'prominence':tail[i]!;
  if(axisWords.has(word)){if(!tail[i+1])fail('missing-axis',id,`Missing value for ${word}.`,'Repair source metadata.');axes[word]=tail[++i]!;}
  else if(category==='sizing'&&['sm','md','lg','xl'].includes(word)&&!axes.size)axes.size=word;
  else roles.push(word);
 }
 const m:TokenMetadata={id,sourcePath,owner,product:product?.slug,layer:product?'product':archetype?'archetype':composition?'semantic':'component',category,family:category==='sizing'?'geometry':composition?'composition':'appearance',property,semanticRole:roles,archetype:archetype?owner:undefined,component:!archetype&&!composition?owner:undefined,provenance:category==='color'?'generateTokenDocument.theme':'generateTokenDocument geometry',...axes};
 if(composition&&category==='sizing')m.family='composition';
 if(declaredProduct){m.provenance=`products/${product!.id}/${category==='color'?'tokens':'components'}`;if(category==='color'&&!colorChannels.has(property))m.family='productColor';}
 if(category==='color'&&!colorChannels.has(property)&&!declaredProduct){
  // Declared shorthand channels in the Core registry (not a guess based on color values).
  const shorthand:Record<string,string>={separator:'border',scrollbar:'background',elevation:'background'};
  if(!shorthand[owner])fail('unknown-channel',id,`Unclassified color property ${property} for ${owner}.`,'Declare the semantic channel in the registry adapter.');
  m.semanticRole=[...roles,property];m.property=shorthand[owner]!;
 }
 return m;
}
function srgbColor(color:FiniteRGBA){return {colorSpace:'srgb',components:[color.r,color.g,color.b],alpha:color.a};}

export function colorScaleMetadata(token:ColorToken,family:'palette'|'role'):TokenMetadata {
  const id=`colors/${family==='palette'?'primitive':'roles'}/${token.name}`;
  return {id,sourcePath:id,owner:'alma',family,category:'color',property:String(token.step),layer:family==='palette'?'primitive':'semantic',semanticRole:token.name.split('/').slice(0,-1),provenance:'generateTokenDocument'};
}

/** Theme-independent color primitives and role aliases shared by export and the Colors preview. */
export function colorScaleTokens(colors:readonly ColorToken[],roles:readonly ColorRoleToken[],colorSpace:'oklch'|'srgb'|'srgb-linked'='oklch'):SourceToken[] {
 return [
  ...colors.map((token):SourceToken=>({metadata:colorScaleMetadata(token,'palette'),type:'color',value:colorSpace==='oklch'?hexColor(token.hex):srgbColor(finiteHexColor(token.hex))})),
  ...roles.map((token):SourceToken=>({metadata:colorScaleMetadata(token,'role'),type:'color',value:alias(`colors/primitive/${token.sourceRef}`)})),
 ];
}

/** Only the native Figma projection materializes colors before serialization. */
export function readRegistry(input:ThemeBuilderConfig,colorSpace:'oklch'|'srgb'|'srgb-linked'='oklch',options:AppearanceExportOptions & {
  onMaterial?:(appearance:string,material:ReturnType<typeof createColorMaterializer>,mode:'light'|'dark')=>void
 }={}):Registry {
 assertFiniteData(input,'config');
 // Vue drafts may be proxies. Clone the JSON configuration without retaining reactivity.
 const config=JSON.parse(JSON.stringify(input)) as ThemeBuilderConfig;config.settings={...config.settings!,includeSemanticAxis:true};
 config.axes=normalizeThemeAppearances(config.axes??createThemeAxes(config.components.dimensions,config.foundations.profile));
 projectContext(config);
 const axes=config.axes,selected={...axes.selection},profile=getAlmaFoundationProfile(config.foundations.profile==='ios'?'mobile':config.foundations.profile??'web');
 const {documents,selected:first}=exportAppearances(config,options,'sorted');
 selected.appearance=first.appearanceContext.id;
 const channels=config.themes.revision?channelInventory(config):undefined
 const tokens:SourceToken[]=[],diagnostics:Registry['diagnostics']=[];
 const add=(metadata:TokenMetadata,type:TokenType,value:unknown,variants?:SourceToken['variants'],extensions?:SourceToken['extensions'])=>tokens.push({metadata,type,value,variants,...extensions?{extensions}:{}});
 const colorLiteral=(hex:string)=>colorSpace!=='oklch'?srgbColor(finiteHexColor(hex)):hexColor(hex);
 const meta=(id:string,family:TokenMetadata['family'],category:TokenMetadata['category'],property:string,layer:TokenMetadata['layer'],semanticRole?:string[]):TokenMetadata=>({id,sourcePath:id,owner:'alma',family,category,property,layer,semanticRole,provenance:'generateTokenDocument'});
 for(const t of first.foundations){
  const {metadata,type}=foundationMetadata(t.name,t.kind);
  add(metadata,type,type==='dimension'?dimension(t.value):type==='duration'?{value:t.value,unit:'ms'}:t.value);
 }
 const scales = colorScaleTokens(first.colors, first.colorRoles, colorSpace);
 if (config.colors.light || config.colors.dark) {
  const bindings = [...documents].map(([id, doc]) =>
   [id, new Map(doc.colorRoles.map(role => [role.name, role.sourceRef]))] as const);
  for (const token of scales) {
   if (token.metadata.family !== 'role') continue;
   const name = token.metadata.id.slice('colors/roles/'.length);
   const variants = bindings.map(([id, roles]) => [id, roles.get(name)] as const);
   if (new Set(variants.map(([, ref]) => ref)).size > 1)
    token.variants = { appearance: Object.fromEntries(variants.map(([id, ref]) => [id, alias('colors/primitive/' + ref)])) };
  }
 }
 tokens.push(...scales);
 for(const t of first.opacity){const p=t.id.split('/');const role=p.slice(1,-1).filter((s,i,a)=>!axisWords.has(s)||!a[i+1]);add(meta(t.id,'opacity','opacity',p.at(-1)!,'semantic',role),'number',alias(t.reference));}
 const colorIds=new Map(first.colors.map(t=>[t.name,`colors/primitive/${t.name}`]));for(const t of first.colorRoles)colorIds.set(t.name,`colors/roles/${t.name}`);
 const materials=new Map([...documents].map(([a,d])=>[a,createColorMaterializer(d.theme.map(t=>({id:t.id,light:t.light.colorRef,dark:t.dark.colorRef,lightColorValue:t.light,darkColorValue:t.dark})),[...d.colors,...d.colorRoles],d.foundations,d.opacity)]));
 if(options.onMaterial)for(const [id,material] of materials)options.onMaterial(id,material,documents.get(id)!.appearanceContext.colorMode);
 const colorValue=(v:{colorRef:string;opacityRef?:string},appearance:string,id:string)=>{
  const target=colorIds.get(v.colorRef)??v.colorRef;
  if(!v.opacityRef)return v.colorRef.startsWith('#')?colorLiteral(v.colorRef):alias(target);
  if(colorSpace==='srgb'){
   const material=materials.get(appearance)!;
   if(!v.colorRef.startsWith('#')&&material.resolveOpacityRatio(v.opacityRef)===1)return alias(target);
   return srgbColor(material.resolve(id,documents.get(appearance)!.appearanceContext.colorMode));
  }
  const sourceAlpha=materials.get(appearance)!.resolve(v.colorRef,documents.get(appearance)!.appearanceContext.colorMode).a;
  if(sourceAlpha!==1 && isMetaColor(v.colorRef)){
   const factor=materials.get(appearance)!.resolveOpacityRatio(v.opacityRef);
   if(factor===1)return alias(target);
   // DTCG carries the effective numeric alpha. The source extension retains both inputs.
   return {colorSpace:'oklch',components:[0,1,2].map(i=>alias(target,['components',String(i)])),alpha:sourceAlpha*factor};
  }
  if(sourceAlpha!==1)fail('unrepresentable-alpha-product',id,'Source multiplies an already translucent color by another opacity reference. DTCG has no multiplication expression.','Use the legacy editable graph to retain this expression; a standard alias-preserving package cannot represent it losslessly.');
  const literal=v.colorRef.startsWith('#')?colorLiteral(v.colorRef):undefined;
  return {colorSpace:colorSpace==='oklch'?'oklch':'srgb',components:literal?.components??[0,1,2].map(i=>alias(target,['components',String(i)])),alpha:alias(v.opacityRef,[])};
 };
 const rows=new Map([...documents].map(([id,document])=>[id,new Map(document.theme.map(row=>[row.id,row]))]));
 const appearanceIds=new Set([...rows.values()].flatMap(theme=>[...theme.keys()]));
 for(const id of [...appearanceIds].sort()){
  if(!rows.get(selected.appearance)!.has(id))fail('context-membership',id,'Token exists only in some appearances.','Declare stable identities across the selected appearance contexts.');
  const m=contractMetadata(id,'color',config);
  const variants:Record<string,unknown>={},compositions:Record<string,{colorRef:string;opacityRef:string}>={};
  for(const [appearance,d]of documents){
   const row=rows.get(appearance)!.get(id);if(!row)fail('context-membership',id,`Missing in ${appearance}.`,'Keep source context membership consistent.');
   const value=row[d.appearanceContext.colorMode];
   variants[appearance]=colorValue(value,appearance,id);
   if((colorSpace==='srgb'||isMetaColor(value.colorRef))&&value.opacityRef)compositions[appearance]={colorRef:colorIds.get(value.colorRef)??value.colorRef,opacityRef:value.opacityRef};
  }
  const derivation=rows.get(selected.appearance)!.get(id)?.borderDerivation
  const sources=Object.fromEntries([...rows].flatMap(([key,theme])=>{
    const source=theme.get(id)?.backgroundSource
    return source?[[key,source]]:[]
  }))
  const extensions={
    ...(channels?.has(id)?{'org.alma.channel':channels.get(id)}:{}),
    ...(Object.keys(sources).length?{'org.alma.background':sources}:{}),
    ...(derivation?{'org.alma.border':Object.fromEntries([...rows].map(([appearance,theme])=>[appearance,theme.get(id)!.borderDerivation]))}:{}),
    ...(Object.keys(compositions).length?{'org.alma.colorCompositions':compositions}:{})
  }
  add(m,'color',variants[selected.appearance],{appearance:variants},Object.keys(extensions).length?extensions:undefined);
 }
 for (const effect of first.backgroundEffects) {
  const parts=effect.id.split('/');
  const variants=Object.fromEntries([...documents].map(([appearance,document])=>{
   const token=document.backgroundEffects.find(token=>token.id===effect.id)!;
   return [appearance,token.reference===undefined?dimension(token.value):alias(token.reference)];
  }));
  const metadata=meta(effect.id,'effect','effect',parts.at(-1)!,'archetype',parts.slice(1,-1));
  metadata.archetype=parts[2];
  if(parts[3]==='treatment')metadata.treatment=parts[4];
  add(metadata,'dimension',variants[selected.appearance],{appearance:variants});
 }
 for(const t of [...first.components,...first.themeGeometry]){
  const m=contractMetadata(t.id,'sizing',config),density=Object.fromEntries((Object.keys(axes.density) as Array<keyof typeof axes.density>).map(d=>{const ref=t.density?.[d]??t.reference;return[d,ref?alias(ref):dimension(t.value!)]}));
  add(m,'dimension',density[selected.density],{density});
 }
 for(const [name,value]of Object.entries(config.typography.weights))add(meta(`weight/${name}`,'weight','typography',name,'primitive'),'fontWeight',value);
 const baseRows=config.themes.revision||config.themes.default?.geometry ? first.typography : generateTypography(config.typography);
 for(const row of baseRows)for(const property of ['fontFamily','fontSize','lineHeight','fontWeight','letterSpacing'] as const){
  const suffix={fontFamily:'font-family',fontSize:'font-size',lineHeight:'line-height',fontWeight:'font-weight',letterSpacing:'letter-spacing'}[property];
  const id=`${row.id}/${suffix}`,m=meta(id,'typography','typography',property,'semantic',row.id.split('-'));m.sourcePath=`typography/${row.id}/${property}`;
  const value=(r:typeof row)=>property==='fontFamily'?r.fontFamily:property==='fontWeight'?(config.typography.weights[r.weightAlias.slice(7)]===r.fontWeight?alias(r.weightAlias):r.fontWeight):dimension(r[property]);
  const appearance=Object.fromEntries([...documents].map(([a,d])=>{const r=d.typography.find(t=>t.id===row.id);if(!r)fail('typography-context',id,`Missing role in ${a}.`,'Keep responsive role identities stable.');return[a,value(r)]}));
  add(m,property==='fontFamily'?'fontFamily':property==='fontWeight'?'fontWeight':'dimension',value(row),{appearance},config.themes.revision?{
    'org.alma.typography':typographyRoles[row.role as keyof typeof typographyRoles]
  }:undefined);
 }
 const typographyConfigs=new Map(Object.keys(axes.appearance).map(appearance=>{
  const {typography}=resolveThemeAxes(config,{...axes,selection:{...selected,appearance}},[]);
  return [appearance,generateThemeContract({...config,typography})];
 }));
 for(const t of generateThemeContract(config).filter(t=>t.id.startsWith('typography/config/'))){
  const p=t.id.split('/'),isFont=t.type==='string';
  const appearance=Object.fromEntries([...documents].map(([id,{appearanceContext:context}])=>{
   const source='sourceAppearance' in context?context.sourceAppearance:id;
   const row=typographyConfigs.get(source)!.find(r=>r.id===t.id)!;
   return [id,isFont?row.value:dimension(Number(row.value))];
  }));
  add(meta(t.id,'typographyConfig','typography',p.at(-1)!,'semantic',p.slice(2,-1)),isFont?'fontFamily':'dimension',isFont?t.value:dimension(Number(t.value)),{appearance});
 }
 const platform=Object.fromEntries(Object.entries(axes.platform).filter(([id])=>!config.platform.context||id===selected.platform).map(([p,v])=>[p,dimension(v.minTargetSize)]));add(meta('platform/interaction/minTargetSize','platform','platform','minTargetSize','semantic',['interaction']),'dimension',platform[selected.platform],{platform});
 for(const d of documents.values())if(!('sourceAppearance' in d.appearanceContext))for(const issue of d.issues)diagnostics.push({severity:issue.severity,code:'source-validation',id:issue.path,message:issue.message,correction:'Resolve the source graph diagnostic before export.'});
 for(const t of tokens)if(t.metadata.sourcePath.includes('violete'))diagnostics.push({severity:'warning',code:'legacy-spelling',id:t.metadata.id,message:'Source palette name is violete; its public spelling is violet.',correction:'Public-name collision detection rejects a separately authored violet palette.'});
 if(config.documentVariables?.variables.some(v=>!v.managed))diagnostics.push({severity:'info',code:'opaque-document',id:'documentVariables',message:'Figma snapshot variables are not the generated semantic registry.',correction:'Use Document variables export for opaque raw snapshots; no ownership is inferred.'});
 diagnostics.push({severity:'info',code:'viewport-equivalence',id:'typography',message:'Desktop and Mobile use identical source metrics; no viewport calibration exists in this model.',correction:'Consumer chooses viewport explicitly; Foundation breakpoints remain metadata.'});
 const backgrounds=backgroundCollection(config,Object.fromEntries([...documents.keys()].map(id=>[id,axes.appearance[id]?.backgroundLayers])));
 for(const token of tokens){
  token.semanticType=ownedType(token.metadata,token.type);
  if(token.semanticType==='dimension' && token.metadata.family!=='typographyConfig')
   diagnostics.push({severity:'warning',code:'unclassified-dimension',id:token.metadata.id,sourcePath:token.metadata.sourcePath,
     message:'Only a dimension is declared for this field.',correction:'Check the owning schema before assigning a semantic type.'});
 }
 return {tokens,...(channels?.size?{channels:Object.fromEntries(channels)}:{}),...(config.themes.revision?{borderContracts:borderContracts(config.themes.revision),surfaceContracts:surfaceContracts(config)}:{}),interaction:config.settings?.interaction,...(hasAuthoredEffects(config)?{effects:first.effects}:{}),recipeOverrides:config.components.recipeOverrides,surfaceMaterials:config.themes.surfaceMaterials,...(backgrounds?{backgrounds}:{}),componentRecipes:first.componentRecipes,appearanceContexts:Object.fromEntries([...documents].map(([id,document])=>[id,document.appearanceContext])),axes:{appearance:{default:selected.appearance,contexts:[...documents.keys()].sort()},density:{default:selected.density,contexts:Object.keys(axes.density).sort()},platform:{default:selected.platform,contexts:Object.keys(platform).sort()},viewport:{default:'desktop',contexts:['desktop','mobile']}},coreVersion:first.semanticCoreVersion,profile:{id:profile.id,version:profile.version},breakpoints:Object.fromEntries(first.foundations.filter(t=>t.kind==='breakpoint').map(t=>[t.name,t.value])),diagnostics};
}
export function hexColor(value:string):OklchColorValue{
 if(!/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value))return fail('color-literal',value,'Unsupported color source.','Provide canonical DTCG color data or a supported sRGB hex literal.');
 return hexToOklchColor(value);
}
