import type { ColorScaleDistribution } from '../../types.js'

/** Map a normalized distance between two successive fixed anchors. */
export function distribute(t: number, policy: ColorScaleDistribution): number {
  const { type, exponent = 1, reverse = false, min = 0, max = 1 } = policy
  if (!['linear','power'].includes(type) || typeof reverse !== 'boolean' ||
      ![t, exponent, min, max].every(Number.isFinite) || t < 0 || t > 1 ||
      min < 0 || max > 1 || min >= max || exponent < .25 || exponent > 4 ||
      Math.abs(Math.round(exponent * 20) - exponent * 20) > 1e-8)
    throw new RangeError('Invalid color scale distribution')
  if (t === 0 || t === 1) return t === 0 ? min : max
  const fraction = type === 'linear' || exponent === 1 ? t :
    reverse ? 1 - (1 - t) ** exponent : t ** exponent
  return min + (max - min) * fraction
}

/** The endpoints and authored seed are mandatory. Only interior stops use the range. */
export function distributedLightness(step: number, anchor: number, policy: ColorScaleDistribution) {
  const { min = 0, max = 1 } = policy
  const fraction = distribute(step <= 500 ? step / 500 : (step - 500) / 500,
    { type:policy.type, exponent:policy.exponent, reverse:policy.reverse })
  distribute(0, policy)
  if (!Number.isFinite(anchor) || anchor < min || anchor > max)
    throw new RangeError('Distribution range must contain the seed tone')
  if (step === 0 || step === 1000) return step === 0 ? 1 : 0
  return step <= 500 ? max + (anchor - max) * fraction : anchor + (min - anchor) * fraction
}
