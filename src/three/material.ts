import { MeshPhysicalMaterial, MeshStandardMaterial, type MeshPhysicalMaterialParameters } from 'three'
import { lite } from '../lib/device'

/** Lacquer and cloth sheen cost a phone a second and third lighting pass per pixel, so there a bit less roughness stands in for them. */
export function surface(o: MeshPhysicalMaterialParameters): MeshStandardMaterial {
  if (!lite) return new MeshPhysicalMaterial(o)
  const { clearcoat = 0, clearcoatRoughness: _c, sheen: _s, sheenRoughness: _r, specularIntensity = 1, roughness = 0.5, ...rest } = o
  return new MeshStandardMaterial({ ...rest, roughness: Math.min(1, roughness * (1 - clearcoat * 0.3) + (1 - specularIntensity) * 0.3) })
}
