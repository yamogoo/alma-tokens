import {hexToOklchColor} from '@alma-tokens/colors';
import {getAlmaFoundationProfile} from '@alma-tokens/foundations';
import {type DocumentVariables} from '../documentVariables';
import configSchema from '../schemas/themeBuilderConfig.schema.json';
import packageInfo from '../../package.json';
import {assertFiniteData} from '../colorMaterialization';
import {exportAppearances,type generateTokenDocument,type AppearanceExportOptions} from './tokenIo';
import {generateThemeContract, type ThemeBuilderConfig, type TypographyRow} from './domain';
import {createThemeAxes, densityContractTokens, resolveThemeAxes, normalizeThemeAppearances} from './themeAxes';
import {generateComponentContracts} from './tokenArchitecture';

export const ALMA_EXTENSION = 'org.alma.theme-builder';
export const DTCG_VERSION = '2025.10';
export const SYSTEM_EXPORT_VERSION = '1.0.0';
type TokenType = 'color' | 'dimension' | 'duration' | 'number' | 'fontFamily' | 'fontWeight' | 'typography' | 'cubicBezier';
export interface DtcgToken {$type: TokenType; $value: unknown; $extensions?: Record<string, unknown>}
export interface DtcgGroup {[key: string]: DtcgGroup | DtcgToken}
type Source = DtcgGroup;
interface Modifier {contexts: Record<string, Source[]>; default: string}

// Percent escapes keep arbitrary authored names reversible without introducing DTCG separators.
export function dtcgPath(id: string): string[] {
  const segments = id.split('/');
  if (segments.some(segment => !segment)) throw new Error(`Empty token path segment: ${id}`);
  return segments.map(segment => segment.replace(/[%.${}]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`));
}
const alias = (id: string) => `{${dtcgPath(id).join('.')}}`;
const pointer = (id: string, property = '') => ({$ref: `#/${dtcgPath(id).map(segment => encodeURIComponent(segment.replace(/~/g, '~0'))).join('/')}/$value${property ? `/${property}` : ''}`});
const dimension = (value: number) => ({value, unit: 'px'});
function put(group: DtcgGroup, id: string, type: TokenType, value: unknown, metadata?: unknown): void {
  const segments = dtcgPath(id);
  let current = group;
  for (const segment of segments.slice(0, -1)) {
    if (!Object.hasOwn(current, segment)) current[segment] = Object.create(null) as DtcgGroup;
    if ('$value' in current[segment]!) throw new Error(`Token/group collision: ${id}`);
    current = current[segment] as DtcgGroup;
  }
  const key = segments.at(-1)!;
  if (Object.hasOwn(current, key)) throw new Error(`Duplicate token path: ${id}`);
  Object.defineProperty(current, key, {enumerable: true, configurable: true, writable: true, value: {
    $type: type, $value: value, ...(metadata === undefined ? {} : {$extensions: {[ALMA_EXTENSION]: metadata}}),
  }});
}
const tree = (): DtcgGroup => Object.create(null) as DtcgGroup;
function color(hex: string) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`Unsupported color literal: ${hex}`);
  return hexToOklchColor(hex);
}
function validate(document: ReturnType<typeof generateTokenDocument>): void {
  const errors = document.issues.filter(issue => issue.severity === 'error');
  if (errors.length) throw new Error(errors.map(issue => `${issue.path}: ${issue.message}`).join('\n'));
}
function typographyTokens(output: Source, rows: TypographyRow[], config: ThemeBuilderConfig['typography']): void {
  for (const [name, weight] of Object.entries(config.weights)) put(output, `weight/${name}`, 'fontWeight', weight);
  for (const row of rows) {
    // A calibration may use a weight absent from the named scale. Preserve its actual value.
    const weightName = row.weightAlias.slice('weight/'.length);
    const fontWeight = config.weights[weightName] === row.fontWeight ? pointer(row.weightAlias) : row.fontWeight;
    put(output, `typography/${row.id}`, 'typography', {
      fontFamily: row.fontFamily, fontSize: dimension(row.fontSize), fontWeight,
      letterSpacing: dimension(row.letterSpacing), lineHeight: row.lineHeight / row.fontSize,
    }, {source: row, lineHeightUnit: 'ratio', sourceLineHeightUnit: 'px', letterSpacingUnit: 'px'});
  }
}

/** A single bundled DTCG resolver, with native DTCG trees as inline sources. No aliases are flattened. */
export function generateDtcgSystemDocument(input: ThemeBuilderConfig,options:AppearanceExportOptions={}) {
  assertFiniteData(input, 'config');
  // The full editable model (including inactive generator settings) is the reproduction source.
  const config = JSON.parse(JSON.stringify(input)) as ThemeBuilderConfig;
  if(!config.themes.revision){
  delete config.typography.calibration?.["subhead-lg"];
  delete config.typography.calibration?.["subhead-md"];
  }
  config.axes = normalizeThemeAppearances(config.axes ?? createThemeAxes(config.components.dimensions,config.foundations.profile));
  const working = JSON.parse(JSON.stringify(config)) as ThemeBuilderConfig;
  working.settings = {...working.settings!, includeSemanticAxis: true};
  working.axes = normalizeThemeAppearances(working.axes ?? createThemeAxes(working.components.dimensions,working.foundations.profile));
  const axes = working.axes;
  const selected = {...axes.selection};
  if (!axes.appearance[selected.appearance] || !axes.density[selected.density] || !axes.platform[selected.platform]) throw new Error('Invalid selected theme axes.');
  const profile = getAlmaFoundationProfile(config.foundations.profile === 'ios' ? 'mobile' : config.foundations.profile ?? 'web');
  const {documents,selected:selectedDocument} = exportAppearances(working,options);
  validate(selectedDocument);
  const base = tree();
  for (const token of selectedDocument.foundations) {
    const type: TokenType = token.kind === 'opacity' || token.kind === 'zIndex' || token.kind === 'z-index' ? 'number' : token.name.startsWith('motion/duration/') ? 'duration' : 'dimension';
    put(base, token.name, type, type === 'dimension' ? dimension(token.value) : type === 'duration' ? {value: token.value, unit: 'ms'} : token.value, {kind: token.kind});
  }
  for (const token of selectedDocument.colors) put(base, `colors/primitive/${token.name}`, 'color', color(token.hex), {sourceId: token.id});
  const varyingRoles = new Set<string>();
  const defaults = new Map(selectedDocument.colorRoles.map(role => [role.name, role.sourceRef]));
  for (const document of documents.values()) for (const role of document.colorRoles)
    if (defaults.get(role.name) !== role.sourceRef) varyingRoles.add(role.name);
  for (const token of selectedDocument.colorRoles) if (!varyingRoles.has(token.name)) put(base, `colors/roles/${token.name}`, 'color', alias(`colors/primitive/${token.sourceRef}`));
  for (const token of selectedDocument.opacity) put(base, token.id, 'number', alias(token.reference));
  for (const token of selectedDocument.themeGeometry) put(base, token.id, 'dimension', token.reference ? alias(token.reference) : dimension(token.value!));

  const appearance: Modifier = {contexts: Object.create(null), default: selected.appearance};
  const appearanceContexts:Record<string,ReturnType<typeof generateTokenDocument>['appearanceContext']>={};
  for (const [id, document] of documents) {
    const mode = document.appearanceContext;
    axes.selection = {...selected, appearance: 'sourceAppearance' in mode ? mode.sourceAppearance : id};
    validate(document);
    appearanceContexts[id]=document.appearanceContext;
    const output = tree();
    for (const role of document.colorRoles) if (varyingRoles.has(role.name))
      put(output, 'colors/roles/' + role.name, 'color', alias('colors/primitive/' + role.sourceRef));
    const colorReference = (ref: string) => document.colorRoles.some(token => token.name === ref) ? `colors/roles/${ref}` : document.colors.some(token => token.name === ref) ? `colors/primitive/${ref}` : ref;
    for (const token of document.theme) {
      const value = token[mode.colorMode];
      const literal = value.colorRef.startsWith('#');
      const source = colorReference(value.colorRef);
      // DTCG property references retain OKLCH channel links and a separate semantic alpha link.
      const result = value.opacityRef ? {
        colorSpace: 'oklch',
        components: literal ? color(value.colorRef).components : [0, 1, 2].map(index => pointer(source, `components/${index}`)),
        alpha: pointer(value.opacityRef),
      } : literal ? color(value.colorRef) : alias(source);
      put(output, token.id, 'color', result, {...value,...(token.borderDerivation?{borderDerivation:token.borderDerivation}:{}),...(token.prominenceDerivation?{prominenceDerivation:token.prominenceDerivation}:{})});
    }
    for (const effect of document.backgroundEffects) put(output,effect.id,'dimension',effect.reference===undefined?dimension(effect.value):alias(effect.reference),{effect:'backgroundBlur'});
    const effectiveTypography = resolveThemeAxes(working, axes, []).typography;
    typographyTokens(output, document.typography, effectiveTypography);
    for (const token of generateThemeContract({...working, typography: effectiveTypography}).filter(token => token.id.startsWith('typography/config/'))) {
      put(output, token.id, token.type === 'string' ? 'fontFamily' : 'dimension', token.type === 'string' ? token.value : dimension(Number(token.value)));
    }
    appearance.contexts[id] = [output];
  }
  const density: Modifier = {contexts: Object.create(null), default: selected.density};
  for (const id of Object.keys(axes.density) as Array<typeof selected.density>) {
    axes.selection = {...selected, density: id};
    const resolved = resolveThemeAxes(working, axes, []);
    const components = generateComponentContracts(working, densityContractTokens(generateThemeContract(working), resolved.dimensions));
    const output = tree();
    for (const token of components) {
      const reference = token.density?.[id] ?? token.reference;
      put(output, token.id, 'dimension', reference ? alias(reference) : dimension(token.value!), {origin: token.origin});
    }
    density.contexts[id] = [output];
  }
  const platform: Modifier = {contexts: Object.create(null), default: selected.platform};
  for (const [id, value] of Object.entries(axes.platform)) {
    const output = tree();
    put(output, 'platform/interaction/minTargetSize', 'dimension', dimension(value.minTargetSize));
    platform.contexts[id] = [output];
  }
  const modifiers:Record<string,Modifier> = {appearance, density, platform};
  const documentSelections=addDocumentSources(config.documentVariables,modifiers,base);
  const index: Record<string, {path: string; type: string; contexts: string[]}> = Object.create(null);
  function indexSource(source: Source, context: string, prefix: string[] = []) {
    for (const [name, entry] of Object.entries(source)) {
      const path = [...prefix, name];
      if ('$value' in entry) {
        const key = path.join('.');
        index[key] ??= {path: path.map(part => part.replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))).join('/'), type: String(entry.$type), contexts: []};
        index[key]!.contexts.push(context);
      } else indexSource(entry as Source, context, path);
    }
  }
  indexSource(base, 'system');
  for (const [axis, modifier] of Object.entries(modifiers)) for (const [context, sources] of Object.entries(modifier.contexts)) for (const source of sources) indexSource(source, `${axis}:${context}`);
  const result = {
    $schema: `https://www.designtokens.org/schemas/${DTCG_VERSION}/resolver.json`,
    name: 'Alma Theme Builder system', version: DTCG_VERSION,
    description: 'Complete token system with preserved aliases and reproducible generator configuration.',
    sets: {system: {sources: [base], $extensions: {[ALMA_EXTENSION]: {
      exportVersion: SYSTEM_EXPORT_VERSION,
      producer: {name: 'theme-builder', version: packageInfo.version, generators: {name: '@alma-tokens', version: packageInfo.version}},
      foundationProfile: profile,
      contracts: {configSchemaVersion: config.schemaVersion, semanticCoreVersion: selectedDocument.semanticCoreVersion, foregroundPairingVersion: selectedDocument.foregroundPairingVersion, componentAppearanceContractVersions: selectedDocument.componentAppearanceContractVersions, componentGeometryContractVersions: selectedDocument.componentGeometryContractVersions},
      config, configSchema, documentSelections, selection: selected, presets: axes.presets, tokenIndex: index,
      appearanceContexts, recipes: selectedDocument.recipes, componentRecipes: selectedDocument.componentRecipes, materialization: selectedDocument.materialization,
      issues: selectedDocument.issues,
      instructions: [
        'Read sets.system.$extensions["org.alma.theme-builder"] for config, configSchema, contracts, selection, presets and tokenIndex and recipe definitions.',
        'Apply sets and the selected modifier contexts in resolutionOrder. Merge token trees by path; preserve $value aliases and property $ref objects.',
        'Token aliases use dot paths; the index maps them to original slash paths. Percent escapes in names are reversible.',
        'Resolve property pointers against the combined token tree, following chained aliases before reading color components. Never flatten references in source files.',
        'All appearance, density and platform contexts are exported. Product namespaces coexist in each tree and inherit from default through aliases.',
        'To reproduce generation, use the exact producer versions and the complete config, including inactive settings, overrides and relationships. Import this file into Theme Builder to edit.',
        'Document variables are mirrored under figma/<collection>/<original path> with independent document:* modifiers. Original values of every type remain in config.documentVariables; types outside DTCG (STRING/BOOLEAN) remain opaque metadata.',
        'Alma owns token relationships only. Optional component namespaces are contracts; they do not prescribe rendering or behavior.',
      ],
    }}}},
    modifiers,
    resolutionOrder: [{$ref: '#/sets/system'}, ...Object.keys(modifiers).map(axis => ({$ref: `#/modifiers/${axis}`}))],
  };
  assertFiniteData(result);
  return result;
}

/** Mirror the document without assigning component or Core meaning to authored names. */
function addDocumentSources(snapshot:DocumentVariables|undefined,modifiers:Record<string,Modifier>,base:Source):Record<string,string> {
  const selection:Record<string,string>={}; if(!snapshot)return selection;
  const collections=new Map(snapshot.collections.map(c=>[c.id,c]));
  const variables=new Map(snapshot.variables.map(v=>[v.id,v]));
  const path=(id:string)=>{const v=variables.get(id),c=v?collections.get(v.collectionId):undefined;if(!v||!c)throw new Error(`Missing document alias source ${id}`);return `figma/${c.name}/${v.name}`};
  const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const isAlias=(v:unknown):v is {type:'VARIABLE_ALIAS';id:string}=>object(v)&&v.type==='VARIABLE_ALIAS'&&typeof v.id==='string';
  const ratioIds=new Set<string>();
  const addRatio=(id:string)=>{if(ratioIds.has(id))return;ratioIds.add(id);for(const value of Object.values(variables.get(id)?.valuesByMode??{}))if(isAlias(value))addRatio(value.id)};
  for(const variable of snapshot.variables)for(const value of Object.values(variable.valuesByMode))if(object(value)&&isAlias(value.opacity))addRatio(value.opacity.id);
  const ratioPath=(id:string)=>{const v=variables.get(id);if(!v)throw new Error(`Missing document opacity ${id}`);return `figmaOpacity/${collections.get(v.collectionId)!.name}/${v.name}`};
  for(const collection of snapshot.collections){
    if(!snapshot.variables.some(v=>v.collectionId===collection.id))continue;
    const axis=`document:${collection.name}`,modifier:Modifier={contexts:Object.create(null),default:collection.defaultModeId};
    for(const mode of collection.modes){
      const output=tree();
      // Figma percent-valued opacity is mirrored as a ratio without flattening alias chains.
      for(const id of ratioIds){const source=variables.get(id);if(!source||source.collectionId!==collection.id)continue;
        const value=source.valuesByMode[mode.modeId];
        const result=isAlias(value)?alias(ratioPath(value.id)):typeof value==='number'?value/100:undefined;
        if(result===undefined)throw new Error(`Unsupported document opacity ${source.name}`);
        put(output,ratioPath(id),'number',result,{sourceVariable:id,sourceUnit:'percent'});
      }
      for(const variable of snapshot.variables.filter(v=>v.collectionId===collection.id)){
        const value=variable.valuesByMode[mode.modeId];if(value===undefined)continue;
        const type:TokenType|undefined=variable.resolvedType==='COLOR'?'color':variable.resolvedType==='FLOAT'?'number':variable.resolvedType==='TIMING'?'duration':variable.resolvedType==='EASING'?'cubicBezier':undefined;
        if(!type||(type==='cubicBezier'&&!Array.isArray(value)&&!isAlias(value)))continue;
        let result:unknown;
        if(isAlias(value))result=alias(path(value.id));
        else if(type==='color'&&object(value)&&'r' in value)result={colorSpace:'srgb',components:[value.r,value.g,value.b],alpha:value.a??1};
        else if(type==='color'&&object(value)&&'color' in value){
          const source=value.color;
          const rgb=isAlias(source)?[0,1,2].map(i=>pointer(path(source.id),`components/${i}`)):object(source)?[source.r,source.g,source.b]:undefined;
          const alpha=isAlias(value.opacity)?pointer(ratioPath(value.opacity.id)):typeof value.opacity==='number'?value.opacity/100:1;
          result={colorSpace:'srgb',components:rgb,alpha};
        }else result=type==='duration'?{value,unit:'s'}:value;
        put(output,path(variable.id),type,result,{sourceVariable:variable.id,managed:variable.managed??false});
      }
      modifier.contexts[mode.modeId]=[output];
    }
    if(collection.modes.length===1){
      const merge=(target:DtcgGroup,source:DtcgGroup)=>{for(const [key,value]of Object.entries(source)){if(target[key]&&!('$value'in target[key]!)&&!('$value'in value))merge(target[key] as DtcgGroup,value as DtcgGroup);else target[key]=value}};
      for(const source of Object.values(modifier.contexts)[0]??[])merge(base,source);
    }else{modifiers[axis]=modifier;selection[axis]=modifier.default;}
  }
  return selection;
}
