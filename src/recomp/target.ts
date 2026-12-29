import type { DolFeature } from '@nemesismods/imperfectlab-core/build/features'
import { dolFeatures } from '@nemesismods/imperfectlab-core/build/features'
import type { BuildTarget } from '@nemesismods/imperfectlab-core/build/target'
import { CACHE_SIZE } from '@nemesismods/imperfectlab-core/mnroi/nfxtool'
import type { Character } from '@nemesismods/imperfectlab-core/package/imperfect'

// Turlin Engine's effect cache and tuning list (the game's are 300,000 bytes and 0x200)
export const EFFECT_CACHE = 450000

export const RECOMP: BuildTarget = {
  maxCharacters: 27,
  effectCacheMax: EFFECT_CACHE,
  tintLimit: EFFECT_CACHE - CACHE_SIZE - 8192,
  listBuffer: 0x1000,
  ghostTwins: true,
  wholeNamePrefixes: true,
  patchDol: false,
}

const LABELS: Record<DolFeature, string> = {
  long_throw: 'long baton throw', stretch_return: 'stretched return hits', charge_rate: 'energy charge rate', air_throw: 'air baton throw',
  shield_throw: 'shield throw', throw_return: 'baton return', throw_damage: 'baton throw damage', sounds: 'own sounds',
  z_energy: 'Z energy drain', z_stealth: 'Z fade and stealth', z_costume: 'Z costume change', z_stats: 'Z stat change', z_size: 'Z size change',
  z_bullet_time: 'Bullet Time', damage_stages: 'damage stages', gun: 'gun', laser: 'laser beam',
  impersonate_moves: "impersonation's moves", impersonate_model: "impersonation's model", impersonate_stats: "impersonation's stats",
  glide: 'gliding', gun_burst: 'burst gun', gun_flash: 'muzzle flash', gun_cutscenes: 'gun in the hand in cutscenes', props: 'props held for moves', grenade: 'grenade', shot: 'shot from a prop', shot_pierce: 'piercing shot',
  wall_run_up: 'no running up walls', wall_dive: 'super wall attack range', blood: 'blood color', cel: 'cel shading', range_pull: 'ranged pickup stretch', cloth_depth: 'enhanced cloth in front of fog', cloth_body: 'enhanced cloth joined and off the body',
}

// what Turlin Engine does in place of ImperfectLab's main.dol patches
export const SUPPORTED: ReadonlySet<DolFeature> = new Set<DolFeature>([
  'long_throw', 'stretch_return', 'charge_rate', 'air_throw', 'shield_throw', 'throw_damage', 'throw_return', 'sounds', 'z_energy', 'z_stealth', 'z_costume', 'z_stats', 'z_size',
  'z_bullet_time', 'damage_stages', 'gun', 'laser', 'impersonate_moves', 'glide', 'gun_burst', 'gun_flash', 'gun_cutscenes', 'props', 'grenade', 'shot', 'shot_pierce',
  'wall_run_up', 'wall_dive', 'blood', 'cel', 'range_pull', 'cloth_depth', 'cloth_body',
])

export function unsupported(c: Character): string[] {
  return dolFeatures(c).filter((f) => !SUPPORTED.has(f)).map((f) => LABELS[f])
}

// how a supported feature differs on Xbox Recomp
const LIMITS: Partial<Record<DolFeature, string>> = {
  laser: 'the laser beam stops at breakable props without breaking them',
  impersonate_moves: "impersonating a different body type hasn't been tested in game",
  blood: "with the blood add-on, the blood is the nearest of the add-on's own colors",
}

export function limits(c: Character): string[] {
  return dolFeatures(c).flatMap((f) => (SUPPORTED.has(f) && LIMITS[f] ? [LIMITS[f]] : []))
}