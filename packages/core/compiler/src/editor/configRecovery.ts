import { resolveColorSteps } from './colorScales';
import {createDocumentColorRecovery} from './documentColorRecovery';
import {sameValue} from '../valueEquality';
import {canonicalSemanticPath,SURFACE_MODEL_ROOT} from '../semanticPath';
import { colorAtStep } from './engines.ts';
import { defaultConfig, generateColors, generateColorRoles, generateFoundations, generateTypography, generateThemeContract, type RecoveredColors, type ScaleProfile, type ThemeBuilderConfig, type TypographyCalibration } from './domain';
import { generateComponentContracts } from './tokenArchitecture';
import { documentIdentity, type DocumentVariables } from '../documentVariables';
const profiles: ScaleProfile[] = ['linear', 'perceptual', 'oklch', 'material', 'hct'];
function rgbHex(value: unknown): string | undefined {
    if (!value || typeof value !== 'object')
        return;
    const v = value as {
        r: number;
        g: number;
        b: number;
        a?: number;
    };
    if (![v.r, v.g, v.b].every(n => Number.isFinite(n) && n >= 0 && n <= 1) || (v.a !== undefined && v.a !== 1))
        return;
    return '#' + [v.r, v.g, v.b].map(n => Math.round(n * 255).toString(16).padStart(2, '0')).join('');
}
const distance = (a: string, b: string) => [1, 3, 5].reduce((sum, i) => sum + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0) / 3;

/** Recovery uses sampled values and real engine candidates. It never claims unique inverse parameters.
 * Arbitrary custom data stays in the document snapshot and does not register Product namespaces.
 */
export function recoverProjectConfig(document: DocumentVariables): ThemeBuilderConfig {
    const config = defaultConfig();
    config.systemPresetId = 'custom';
    config.products = [];
    config.components.enabled = [];
    config.settings = { persistLocalConfig: true, syncStyles: false, includeSemanticAxis: true };
    config.documentVariables = document;
    const collectionName = new Map(document.collections.map(c => [c.id, c.canonicalName??c.name]));
    const variables = new Map(document.variables.map(v => [v.id, v]));
    const groups = new Map<string, Map<number, string>>(), roleFamilies = new Map<string, Map<string,number>>();
    const recovery: RecoveredColors = { version: 1, initialProfile: config.colors.profile, roles: [], palettes: [], unresolved: ['Foundation profile and generator intent are not uniquely recoverable from values; unknown properties remain protected in the raw snapshot.'] };
    const scalar = (v: DocumentVariables['variables'][number], modeId?: string, seen = new Set<string>()): unknown => {
        if (seen.has(v.id))
            return;
        seen.add(v.id);
        const collection = document.collections.find(c => c.id === v.collectionId), value = v.valuesByMode[modeId ?? collection?.defaultModeId ?? ''];
        if (value && typeof value === 'object' && (value as {
            type?: string;
        }).type === 'VARIABLE_ALIAS') {
            const source = variables.get((value as {
                id: string;
            }).id);
            return source ? scalar(source, undefined, seen) : undefined;
        }
        return value;
    };
    const foundationNames = new Set(generateFoundations(config.foundations).map(t => t.name));
    config.foundations.values = {};
    const typographyIds = new Set(generateTypography(config.typography).map(t => t.id));
    config.typography.calibration = {};
    const metricNames: Record<string, keyof TypographyCalibration> = { 'font-size': 'fontSize', 'line-height': 'lineHeight', 'letter-spacing': 'letterSpacing', 'font-weight': 'fontWeight', 'font-family': 'fontFamily', fontSize: 'fontSize', lineHeight: 'lineHeight', letterSpacing: 'letterSpacing', fontWeight: 'fontWeight', fontFamily: 'fontFamily' };
    for (const v of document.variables) {
        const collection = collectionName.get(v.collectionId), value = scalar(v);
        if (collection === 'Foundations' && foundationNames.has(v.name) && !v.name.startsWith('opacity/') && typeof value === 'number' && Number.isFinite(value))
            config.foundations.values[v.name] = String(v.resolvedType) === 'TIMING' ? value * 1000 : value;
        if (collection === 'Typography') {
            const slash = v.name.lastIndexOf('/'), id = v.name.slice(0, slash), metric = metricNames[v.name.slice(slash + 1)];
            if (typographyIds.has(id) && metric && ((metric === 'fontFamily' && typeof value === 'string') || (metric !== 'fontFamily' && typeof value === 'number' && Number.isFinite(value)))) {
                const calibration = config.typography.calibration[id] ??= {};
                (calibration as Record<string, unknown>)[metric] = value;
            }
        }
    }
    const contract = generateComponentContracts(config, generateThemeContract(config)), registered = new Map(contract.map(t => [t.id, t]));
    for (const v of document.variables) {
        if (!['Components', 'Density'].includes(collectionName.get(v.collectionId) ?? ''))
            continue;
        const id = documentIdentity(v.name), declared = registered.get(id);
        if (!declared)
            continue;
        const collection = document.collections.find(c => c.id === v.collectionId)!, density: Partial<Record<'default' | 'compact' | 'comfortable', string>> = {};
        for (const mode of collection.modes) {
            const key = mode.name.toLowerCase();
            if (key !== 'default' && key !== 'compact' && key !== 'comfortable')
                continue;
            const rawValue=v.valuesByMode[mode.modeId],composition=rawValue&&typeof rawValue==='object'&&'color'in rawValue?rawValue as {color:unknown;opacity?:unknown}:undefined;
            const value = composition?.color??rawValue, source = value && typeof value === 'object' && (value as {
                type?: string;
            }).type === 'VARIABLE_ALIAS' ? variables.get((value as {
                id: string;
            }).id) : undefined;
            if (source) {
                const ref = collectionName.get(source.collectionId) === 'Foundations' ? source.name : documentIdentity(source.name);
                if (foundationNames.has(ref) || registered.has(ref))
                    density[key] = ref;
            }
            else if (typeof value === 'number')
                recovery.unresolved.push(`Literal geometry ${v.name}/${mode.name}=${value} preserved raw; no arbitrary Foundation reference inferred`);
        }
        if (Object.keys(density).length)
            config.components.overrides.push({ ...declared, id, density: { ...declared.density, ...density }, origin: 'user' });
    }
    for (const v of document.variables) {
        if (collectionName.get(v.collectionId) === 'Colors' && v.resolvedType === 'COLOR') {
            const match = v.name.match(/^(.*)\/(\d+)$/), hex = rgbHex(Object.values(v.valuesByMode)[0]);
            if (!match || !hex) {
                recovery.unresolved.push(`Unsampled color ${v.name}: alias, alpha or unsupported value preserved raw`);
                continue;
            }
            const stop = Number(match[2]);
            if (stop < 0 || stop > 1000) {
                recovery.unresolved.push(`Unsupported stop ${v.name}`);
                continue;
            }
            const group = groups.get(match[1]) ?? new Map();
            group.set(stop, hex);
            groups.set(match[1], group);
        }
        if (collectionName.get(v.collectionId) === 'Color Roles')
            for (const value of Object.values(v.valuesByMode)) {
                const id = value && typeof value === 'object' && (value as {
                    type?: string;
                }).type === 'VARIABLE_ALIAS' ? (value as {
                    id: string;
                }).id : undefined;
                const source = id && variables.get(id), family = source && source.name.slice(0, source.name.lastIndexOf('/'));
                if (source && collectionName.get(source.collectionId) === 'Colors')
                    recovery.roles.push({ name: v.name, sourceRef: source.name });
                if (family) {
                    const roles = roleFamilies.get(family) ?? new Map<string,number>(),role=v.name.split('/')[0];
                    roles.set(role,(roles.get(role)??0)+1);
                    roleFamilies.set(family, roles);
                }
            }
    }
    config.colors.sources = [];
    for (const [name, values] of groups) {
        const stops = [...values.keys()].sort((a, b) => a - b), seed = values.get(500) ?? values.get(stops.reduce((a, b) => Math.abs(a - 500) < Math.abs(b - 500) ? a : b))!;
        let best: {
            profile: ScaleProfile;
            error: number;
        } = { profile: config.colors.profile, error: Infinity };
        // All currently supported strategy families, evaluated against every recovered stop they generate.
        for (const profile of profiles) {
            let total = 0;
            for (const [stop, hex] of values)
                total += distance(hex, colorAtStep({ id: 'recovered', name, hex: seed, role: 'Custom' }, profile, stop));
            const error = total / values.size;
            if (error < best.error || (error === best.error && profile === config.colors.profile))
                best = { profile, error };
        }
        const roleCounts=roleFamilies.get(name)??new Map<string,number>(),roles=[...roleCounts.keys()].sort((a,b)=>(roleCounts.get(b)!-roleCounts.get(a)!)||a.localeCompare(b)),role=roles[0]??'custom';
        if(roles.length>1)recovery.unresolved.push(`Palette ${name} supplies multiple Color Roles (${roles.join(', ')}); ${role} is the source-editor label only. All authored role aliases remain unchanged.`);
        recovery.palettes.push({ name, seed, profile: best.profile, stops, values: Object.fromEntries(values), meanError: best.error, confidence: best.error === 0 ? 'exact' : 'fitted', role, roleConfidence: roles.length === 1 ? 'alias' : 'unknown' });
        config.colors.sources.push({ id: `recovered-${config.colors.sources.length}`, name, hex: seed, role: role.charAt(0).toUpperCase() + role.slice(1) });
    }
    if (groups.size) {
        config.colors.steps = [...new Set([...resolveColorSteps(config.colors), ...recovery.palettes.flatMap(palette => palette.stops)])].sort((a,b) => a-b);
        config.colors.profile = recovery.palettes[0].profile;
        recovery.initialProfile = config.colors.profile;
        config.colors.recovery = recovery;
    }
    adoptDocumentThemeValues(config,document,recovery.unresolved);
    return config;
}

function adoptDocumentThemeValues(config:ThemeBuilderConfig,document:DocumentVariables,unresolved:string[],selected?:Set<string>):void {
    // Authored theme aliases are authoritative. Never replace them with stale description metadata.
    const collectionName=new Map(document.collections.map(c=>[c.id,c.canonicalName??c.name])),variables=new Map(document.variables.map(v=>[v.id,v]));
    const recoveredColor=createDocumentColorRecovery(config,document),recoveredAlpha=recoveredColor.alphaBindings;
    const palette=selected?generateColors(config.colors):[],knownColors=new Map([...palette,...(selected?generateColorRoles(config.colors,palette):[])].map(c=>[c.name,c.hex]));
    const liveColor=(id:string,seen=new Set<string>()):unknown=>{if(seen.has(id))return;seen.add(id);const v=variables.get(id),c=document.collections.find(c=>c.id===v?.collectionId);if(!v||!c||c.modes.length!==1)return;const value=v.valuesByMode[c.defaultModeId];return value&&typeof value==='object'&&'type'in value&&value.type==='VARIABLE_ALIAS'&&'id'in value?liveColor(String(value.id),seen):value;};
    const matchesPalette=(id:string,hex:string|undefined)=>{if(!hex)return false;const value=liveColor(id);if(!value||typeof value!=='object'||!('r'in value)||!('g'in value)||!('b'in value)||'a'in value&&value.a!==1)return false;return ['r','g','b'].every((key,index)=>{const expected=parseInt(hex.slice(1+index*2,3+index*2),16)/255,actual=(value as Record<string,unknown>)[key];return actual===expected||actual===Math.fround(expected);});};
    const aliases = new Map(config.themes.aliases.map(a => [documentIdentity(a.exportId ?? a.id), a]));
    const declaredTheme=selected?new Set(generateThemeContract(config).map(a=>documentIdentity(a.id))):undefined;
    const declaredOpacity=selected?new Set([...config.opacity.map(a=>a.id),...generateFoundations(config.foundations).filter(a=>a.name.startsWith('opacity/')).map(a=>a.name)]):undefined;
    for (const v of document.variables) {
        if (collectionName.get(v.collectionId) !== 'Theme'||selected&&!selected.has(v.id))
            continue;
        const identity=documentIdentity(v.name),surface=identity.startsWith(SURFACE_MODEL_ROOT+'/')&&/\/state\/(default|hover|pressed|focused|selected|disabled)\/(background|foreground|border)$/.test(identity);
        let alias:Partial<import("./domain").SemanticAlias>|undefined=aliases.get(identity);
        if(surface){
            const templateId=identity.replace(/\/state\/[^/]+/,'');
            let template=aliases.get(templateId);
            if(!template&&selected){
                const base=aliases.get(templateId.replace(/\/prominence\/(high|medium)\//,'/prominence/low/'));
                if(!base)continue;
                // Legacy values still own their original prominence identity.
                // Low supplies only missing template metadata, never the destination.
                template={...base,id:templateId,exportId:templateId,semantic:undefined};config.themes.aliases.push(template);aliases.set(templateId,template);
            }
            if(!template){template={id:templateId,exportId:templateId,label:'Authored Surface',light:'',dark:'',lightOrigin:'auto',darkOrigin:'auto'};config.themes.aliases.push(template);aliases.set(templateId,template);}
            config.themes.stateOverrides??={};
            alias=config.themes.stateOverrides[identity]??={light:template.light,dark:template.dark,lightOrigin:'auto',darkOrigin:'auto'};
        }
        if(!alias)continue;
        const collection = document.collections.find(c => c.id === v.collectionId)!;
        for (const mode of collection.modes) {
            const key = mode.name.toLowerCase();
            if (key !== 'light' && key !== 'dark')
                continue;
            const rawValue=v.valuesByMode[mode.modeId],composition=rawValue&&typeof rawValue==='object'&&'color'in rawValue?rawValue as {color:unknown;opacity?:unknown}:undefined;
            const value = composition?.color??rawValue, source = value && typeof value === 'object' && (value as {
                type?: string;
            }).type === 'VARIABLE_ALIAS' ? variables.get((value as {
                id: string;
            }).id) : undefined;
            const outerOpacity=composition?.opacity,opaqueOuter=!composition||outerOpacity===undefined||outerOpacity!==null&&typeof outerOpacity==='object'&&'id'in outerOpacity&&recoveredColor.isOpaqueOpacity(String(outerOpacity.id));
            const alphaBinding=source&&opaqueOuter?recoveredAlpha.get(source.id):undefined;
            let ref = alphaBinding?.colorRef??(source ? (collectionName.get(source.collectionId)==='Theme'?documentIdentity(source.name):source.name) : rgbHex(value));
            if(source?.name.startsWith('generated/alpha/')&&!alphaBinding){
                const reason=`Cannot recover color/opacity of ${source.name}; original variable and alias IDs remain protected in the raw snapshot.`;unresolved.push(reason);
                if(surface){const model=config.themes.surfaceModel!;model.protectedSources??={};model.protectedSources[identity]??={};model.protectedSources[identity][key]=reason;}
            }
            if(selected&&source&&!alphaBinding&&(collectionName.get(source.collectionId)==='Theme'?!declaredTheme!.has(documentIdentity(source.name)):!knownColors.has(source.name)))ref=undefined;
            if(selected&&surface&&((composition&&!alphaBinding)||!ref||source&&!alphaBinding&&!matchesPalette(source.id,knownColors.get(source.name)))){
                const reason=composition?'Legacy native Figma composition is preserved exactly; generator opacity must be verified before deriving Soft.':!ref?'Legacy Figma value has no lossless declared generator reference; raw value and alias IDs are preserved.':'Live Figma palette differs from the saved generator; Strong aliases are preserved and Soft awaits verified palette recovery.';
                config.themes.surfaceModel!.protectedSources??={};config.themes.surfaceModel!.protectedSources[identity]??={};config.themes.surfaceModel!.protectedSources[identity][key]=reason;
                unresolved.push(reason);
            }
            if (ref) {
                if(surface&&selected&&/\/(foreground|border)$/.test(identity)&&alias[`${key}Origin`]==='user')continue;
                alias[key] = ref;
                // Recovery is a snapshot, not a manual edit. Keep derived channels relational.
                alias[`${key}Origin`] = surface&&identity.endsWith('/foreground')?'auto':surface&&identity.endsWith('/border')?'inherited':'user';
                if(alphaBinding)alias[`${key}OpacityRef`]=alphaBinding.opacityRef;
                if(!alphaBinding&&composition?.opacity&&typeof composition.opacity==='object'&&'id'in composition.opacity){
                    const opacitySource=variables.get(String(composition.opacity.id));
                    if(opacitySource&&(!selected||declaredOpacity!.has(canonicalSemanticPath(opacitySource.name))))alias[`${key}OpacityRef`]=canonicalSemanticPath(opacitySource.name);
                    else {const reason=`Unresolved opacity alias ${String(composition.opacity.id)} at ${identity}/${key}; original composition remains in raw snapshot.`;unresolved.push(reason);if(surface){const model=config.themes.surfaceModel!;model.protectedSources??={};model.protectedSources[identity]??={};model.protectedSources[identity][key]=reason;}}
                }
                if(surface&&identity.includes('/state/default/')){
                    const template=aliases.get(identity.replace(/\/state\/[^/]+/,''))!;template[key]=ref;template[`${key}Origin`]=alias[`${key}Origin`];if(alias[`${key}OpacityRef`])template[`${key}OpacityRef`]=alias[`${key}OpacityRef`];
                }
            }
        }
    }
}

/** Temporary, one-shot value import. It never replaces the saved generator configuration. */
export function migrateLegacyFigmaSurfaceValues(config:ThemeBuilderConfig,document:DocumentVariables):number {
 const collections=new Map(document.collections.map(c=>[c.id,c.canonicalName??c.name]));
 const model=config.themes.surfaceModel!;
 const processed=new Set(model.legacyFigmaValues?.variableIds??[]);
 const pending=document.variables.filter(v=>collections.get(v.collectionId)==='Theme'&&v.resolvedType==='COLOR'&&(/^theme\/default\/(?:color\/)?(?:archetypes|models)\/interactive\//.test(v.name)||/^theme\/default\/(?:color\/)?models\/surface\/.*\/prominence\/(?:strong|soft)\//.test(v.name))&&!processed.has(v.id));
 if(!pending.length)return 0;
 const previousAliases=JSON.parse(JSON.stringify(config.themes.aliases)) as typeof config.themes.aliases,previousOverrides=JSON.parse(JSON.stringify(config.themes.stateOverrides??{})) as NonNullable<typeof config.themes.stateOverrides>;
 const unresolved:string[]=[];adoptDocumentThemeValues(config,document,unresolved,new Set(pending.map(v=>v.id)));
 for(const v of pending)processed.add(v.id);
 const archivedAliases=new Map(model.legacyFigmaValues?.previousAliases?.map(alias=>[alias.id,alias])??[]),archivedOverrides={...model.legacyFigmaValues?.previousStateOverrides};
 for(const alias of previousAliases)if(!sameValue(alias,config.themes.aliases.find(current=>current.id===alias.id))&&!archivedAliases.has(alias.id))archivedAliases.set(alias.id,alias);
 for(const [id,value]of Object.entries(previousOverrides))if(!sameValue(value,config.themes.stateOverrides?.[id])&&!archivedOverrides[id])archivedOverrides[id]=value;
 model.legacyFigmaValues={version:1,variableIds:[...processed].sort(),...(archivedAliases.size?{previousAliases:[...archivedAliases.values()]}:{}),...(Object.keys(archivedOverrides).length?{previousStateOverrides:archivedOverrides}:{})};
 config.documentVariables=JSON.parse(JSON.stringify(document)) as DocumentVariables;
 config.migrationIssues=(config.migrationIssues??[]).filter(issue=>issue.id!=='legacy-figma-surface-values-v1');
 config.migrationIssues.push({id:'legacy-figma-surface-values-v1',severity:'warning',path:SURFACE_MODEL_ROOT,message:`Imported ${pending.length} legacy Figma Surface values as authored High/Medium overrides; raw values and alias IDs remain protected during migration.`});
 return pending.length;
}
