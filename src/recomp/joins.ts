import { LabError } from '@nemesismods/imperfectlab-core/errors'
import { readXpr, writeXpr } from '@nemesismods/imperfectlab-core/xbox/xpr'
import type { CutPatch } from '@nemesismods/workspace'

export interface StockDisc {
  has(path: string): boolean
  entry(path: string): Uint8Array
}

async function sha256(b: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', b as Uint8Array<ArrayBuffer>))
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('')
}

const hex = (h: string) => Uint8Array.from({ length: h.length / 2 }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16))

// a picture with a name global.xpr already has replaces it; the rest go on the end
export function joinGlobalXpr(global: Uint8Array, add: Uint8Array): Uint8Array {
  const texs = readXpr(global)
  const at = new Map(texs.map((t, i) => [t.name, i]))
  for (const t of readXpr(add)) {
    const i = at.get(t.name)
    if (i === undefined) texs.push(t)
    else texs[i] = t
  }
  return writeXpr(texs)
}

export async function joinCutPatch(stock: Uint8Array, p: CutPatch): Promise<Uint8Array> {
  if ((await sha256(stock)) !== p.stock) throw new LabError(`the game's ${p.file} is not the one this add-on was made for`)
  const parts: Uint8Array[] = []
  let at = 0
  for (const [off, del, add] of p.hunks) {
    parts.push(stock.subarray(at, off), hex(add))
    at = off + del
  }
  parts.push(stock.subarray(at))
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0))
  let o = 0
  for (const b of parts) { out.set(b, o); o += b.length }
  if ((await sha256(out)) !== p.result) throw new LabError(`${p.file}: the add-on's change did not apply cleanly`)
  return out
}
