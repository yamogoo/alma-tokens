import { splitTokenPath, tokenTypes, type TokenTypeId } from '@alma-tokens/core-tokens'
import { propertyKind, tokenKind } from '@alma-tokens/tokens/recipe-token-kinds'
import type { TokenMetadata, TokenType } from './types'

/** Map existing declared owners. Never deduce a custom role from a similar path. */
export function ownedType(m:TokenMetadata, representation:TokenType):TokenTypeId {
  if (m.category==='opacity' && representation==='number') return 'opacity'
  if (m.family==='foundation' && representation==='number' && splitTokenPath(m.sourcePath)[0]==='zIndex')return 'zIndex'
  if (representation!=='dimension') return representation
  if (m.family==='typography' && ['fontSize','lineHeight','letterSpacing'].includes(m.property))return m.property as TokenTypeId
  if (m.family==='platform' && m.property==='minTargetSize')return 'sizing'
  if (m.family==='typographyConfig' && m.property==='baseSize')return 'fontSize'
  // lineHeightStep is a quantization interval, not a line height ratio.
  if (m.family==='typographyConfig' && m.property==='lineHeightStep')return 'dimension'
  const kind=m.family==='foundation' ? splitTokenPath(m.sourcePath)[0]
    : m.family==='composition' ? tokenKind(m.sourcePath) : propertyKind(m.property)
  if (kind==='radius')return 'borderRadius'
  if (kind==='strokeWidth' || kind==='stroke')return 'borderWidth'
  if (kind && Object.hasOwn(tokenTypes,kind)&&tokenTypes[kind as TokenTypeId].valueType==='dimension')return kind as TokenTypeId
  return representation
}
