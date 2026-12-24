import { rgbToHls } from '@nemesismods/imperfectlab-core/build/colorsys'
import { hexAlpha, hexRgb } from '@nemesismods/imperfectlab-core/build/effects'
import type { BloodCharacter } from '@nemesismods/imperfectlab-core/game/dol'

// The blood add-on's colors: Turlin Engine's BLOOD numbers and what they look like
const NONE = 5
const COLORS: [number, string][] = [[0, '#910408'], [1, '#2D870A'], [2, '#D26410'], [3, '#1428A0'], [4, '#5A0406'], [6, '#50F01E'], [7, '#8C19D2']]

// The number nearest a color, by hue first
export function bloodNumber(color: string): number {
  if (hexAlpha(color) === 0) return NONE
  const at = (c: string) => {
    const [h, l, s] = rgbToHls(...(hexRgb(c).map((v) => v / 255) as [number, number, number]))
    const chroma = s * (1 - Math.abs(2 * l - 1))
    return [chroma * Math.cos(2 * Math.PI * h), chroma * Math.sin(2 * Math.PI * h), l / 2]
  }
  const want = at(color)
  const far = (c: string) => at(c).reduce((n, v, i) => n + (v - want[i]) ** 2, 0)
  return COLORS.reduce((best, c) => (far(c[1]) < far(best[1]) ? c : best))[0]
}

// Each of the game's blood effects with its copy, per costume
export const bloodLines = (e: BloodCharacter): string[] => [...e.copies[0]].map(([name, copy]) => `${name} ${copy} ${e.copies[1].get(name) ?? copy}`)
