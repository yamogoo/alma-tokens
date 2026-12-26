import { generateTypography, type TypographyCalibration } from '@alma-tokens/typography'
import type { ThemeBuilderConfig } from './domain'

type Foundation = ThemeBuilderConfig['typography']
type Base = Partial<Pick<Foundation,'baseSize'|'scale'|'lineHeightMode'>> &
  Pick<TypographyCalibration,'fontFamily'|'fontWeight'|'letterSpacing'>
export interface ThemeGeometry {
  typography?: {
    base?: Base
    roles?: Record<string,TypographyCalibration>
    sizes?: Record<string,TypographyCalibration>
  }
}

/** Apply sparse geometry layers to the existing generator inputs, never to Foundation rows. */
export function themeTypography(foundation: Foundation, layers: readonly {id:string;geometry?:ThemeGeometry}[]) {
  const effective = {...foundation, calibration:{...foundation.calibration}}
  const provenance:Record<string,string> = {}
  const rows = generateTypography(foundation)
  const roles = new Set(rows.map(row=>row.role))
  const ids = new Set(rows.map(row=>row.id))
  const typography = layers.flatMap(({id,geometry})=>geometry?.typography ? [{id,...geometry.typography}] : [])
  for (const {id,base,roles:byRole,sizes} of typography) {
    for (const role of Object.keys(byRole ?? {})) if (!roles.has(role)) throw Error('Unknown typography role '+role)
    for (const key of Object.keys(sizes ?? {})) if (!ids.has(key)) throw Error('Unknown typography size '+key)
    if (!base) continue
    for (const key of ['baseSize','scale'] as const) if (base[key]!==undefined) {
      if (!Number.isFinite(base[key]) || base[key]<=0) throw Error('Invalid typography '+key)
      effective[key]=base[key]
      provenance['base.'+key]=id
    }
    if (base.lineHeightMode!==undefined) {
      if (!['grid-4','grid-8','normal','optical'].includes(base.lineHeightMode)) throw Error('Invalid line height mode')
      effective.lineHeightMode=base.lineHeightMode
      provenance['base.lineHeightMode']=id
    }
  }
  for (const row of rows) {
    for (const kind of ['base','roles','sizes'] as const) for (const layer of typography) {
      const fields:TypographyCalibration|undefined=kind==='base'?layer.base:
        kind==='roles'?layer.roles?.[row.role]:layer.sizes?.[row.id]
      if (!fields) continue
      const patch:TypographyCalibration={...effective.calibration[row.id]}
      for (const field of ['fontFamily','fontWeight','fontSize','lineHeight','letterSpacing'] as const) {
        const value=fields[field]
        if (value===undefined) continue
        if (field==='fontFamily') {
          if (typeof value!=='string' || !value.trim() || /[;{}\n\r]/.test(value)) throw Error('Invalid font family')
          patch.fontFamily=value
        } else {
          if (typeof value!=='number' || !Number.isFinite(value) || (field!=='letterSpacing' && value<=0) ||
              (field==='fontWeight' && (!Number.isInteger(value)||value>1000))) throw Error('Invalid typography '+field)
          patch[field]=value
        }
        provenance[row.id+'.'+field]=layer.id+'.'+kind
      }
      if (Object.keys(patch).length) effective.calibration[row.id]=patch
    }
  }
  return {effective,provenance}
}
