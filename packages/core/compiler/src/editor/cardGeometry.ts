import {generateAlmaFoundations} from '@alma-tokens/foundations';
import {createThemeAxes} from './themeAxes';
import type {GeometryReference,ThemeBuilderConfig,ThemeDimensionConfig} from './domain';

export const CARD_GEOMETRY_CONTRACT_VERSION='1.0.0';
export const CARD_SIZES=['sm','md','lg'] as const;
export const CARD_DENSITIES=['default','compact','comfortable'] as const;
export const CARD_PROPERTIES=['paddingInline','paddingBlock','radius'] as const;
export interface CardGeometryConfig {
 version:1;
 profile:string;
 density:Record<typeof CARD_DENSITIES[number],Record<typeof CARD_SIZES[number],Record<typeof CARD_PROPERTIES[number],GeometryReference>>>;
}

/** Card geometry calibration, independent of static/interactive appearance. */
export function defaultCardGeometry(config:ThemeBuilderConfig):CardGeometryConfig {
 const profile=config.foundations.profile??'web';
 const axes=createThemeAxes(config.components.dimensions,config.foundations.profile);
 const density=Object.fromEntries(CARD_DENSITIES.map(mode=>[mode,Object.fromEntries(CARD_SIZES.map(size=>{
  const old=axes.density[mode].card[size];
  return [size,{paddingInline:old.padding,paddingBlock:old.padding,radius:old.radius}];
 }))])) as CardGeometryConfig['density'];
 if(['web','desktop','desktop-modern-ide'].includes(profile))for(const mode of CARD_DENSITIES){
  const middle=mode==='compact'?['spacing/2','spacing/2']:mode==='comfortable'?['spacing/4','spacing/4']:['spacing/9','spacing/8'];
  const radius=mode==='compact'?['radius/2','radius/3','radius/4']:mode==='comfortable'?['radius/4','radius/6','radius/0']:['radius/3','radius/4','radius/6'];
  density[mode]={sm:{paddingInline:'spacing/8',paddingBlock:'spacing/7',radius:radius[0] as GeometryReference},md:{paddingInline:middle[0] as GeometryReference,paddingBlock:middle[1] as GeometryReference,radius:radius[1] as GeometryReference},lg:{paddingInline:'spacing/9',paddingBlock:'spacing/8',radius:radius[2] as GeometryReference}};
 }
 // Profile-local vocabulary is authoritative; fallback stays within that profile's legacy calibration.
 const names=new Set(generateAlmaFoundations({...config.foundations,platform:profile==='ios'?'mobile':profile}).map(t=>t.name));
 for(const mode of CARD_DENSITIES)for(const size of CARD_SIZES)for(const property of CARD_PROPERTIES)if(!names.has(density[mode][size][property])){
  const legacy=axes.density[mode].card[size];density[mode][size][property]=property==='radius'?legacy.radius:legacy.padding;
 }
 return {version:1,profile,density};
}
export function effectiveCardGeometry(config:ThemeBuilderConfig):CardGeometryConfig {
 const current=config.components.card;
 return current?.version===1&&current.profile===(config.foundations.profile??'web')?current:defaultCardGeometry(config);
}

/** Preserve authored calibration independently from Surface appearance. */
export function initializeCardGeometry(config:ThemeBuilderConfig,baselineDimensions?:ThemeDimensionConfig):void {
 if(config.components.card){
  if(config.components.card.version!==1)throw new Error('Unsupported Card geometry contract version');
  if(config.components.card.profile!==(config.foundations.profile??'web'))config.components.card=defaultCardGeometry(config);
  return;
 }
 const calibration=defaultCardGeometry(config);
 if(config.schemaVersion<42&&baselineDimensions){
  const defaults=createThemeAxes(baselineDimensions,config.foundations.profile);
  for(const mode of CARD_DENSITIES)for(const size of CARD_SIZES){
   const source=config.axes?.density[mode]?.card?.[size]??config.components.dimensions.card?.[size],baseline=defaults.density[mode].card[size];
   if(source?.padding&&source.padding!==baseline.padding){calibration.density[mode][size].paddingInline=source.padding;calibration.density[mode][size].paddingBlock=source.padding;}
   if(source?.radius&&source.radius!==baseline.radius)calibration.density[mode][size].radius=source.radius;
  }
 }
 config.components.card=calibration;
}
