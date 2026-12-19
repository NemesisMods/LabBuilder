import { LabError } from '@nemesismods/imperfectlab-core/errors'
import { type Addon, type Arena, type Members, parseCutPatches, readAddon, readArena } from '@nemesismods/workspace'
import { unzipSync } from 'fflate'
import type { PortFolder } from './install'
import { joinCutPatch, joinGlobalXpr, type StockDisc } from './joins'

export interface PackageFile { source: string; bytes: Uint8Array }

export const FIRST_STAGE = 8
export const MAX_ARENAS = 17
const JOINS = 'the add-on joins'
const JOINS_LIST = 'addons/_joins.files.txt'
// files Turlin Engine writes into mods at every start
const ENGINE_FILES = ['Misc/Global.not', 'Misc/game.nfx', 'Misc/nvblist.txt', 'Misc/clashMP.nsc', 'HUD/hudENG.2.xsh', 'HUD/turlin_overlays.txt', 'characters/roster.txt', 'characters/order.txt']

const lines = (d: Uint8Array | null) => (d ? new TextDecoder().decode(d).split(/\r?\n/).filter((l) => l && !l.startsWith('#')) : [])
const ascii = (t: string) => new TextEncoder().encode(t)
const listFile = (head: string, paths: string[]) => ascii([`# ${head}`, ...paths].join('\r\n') + '\r\n')
const dirOf = (p: string) => p.slice(0, p.lastIndexOf('/') + 1)

export const arenaList = (name: string) => `Stages/${name}.files.txt`
export const addonList = (id: string) => `addons/${id}.files.txt`

// the engine takes stages in file-name order and finds a stage's HUD overlay by the .stage file's stem
export function arenaPath(a: Arena, slot: number, path: string): string {
  const pre = `Stages/${String(slot).padStart(2, '0')}_`
  if (path === a.stage) return `${pre}${a.internal_name}.stage`
  if (path.toLowerCase() === `stages/${a.internal_name}_overlayeng.xsh`.toLowerCase()) return `${pre}${a.internal_name}_overlayENG.xsh`
  return path
}

async function listed(port: PortFolder, dir: string, re: RegExp): Promise<string[]> {
  return (await port.list(`mods/${dir}`).catch(() => [])).filter((n) => re.test(n)).map((n) => dir + n)
}

interface Loaded<T> { source: string; pkg: T; members: Members }

async function load<T>(f: PackageFile, read: (m: Members) => Promise<{ ok: true; package: T } | { ok: false; problems: string[] }>, problems: string[]): Promise<Loaded<T> | null> {
  let members: Members
  try { members = unzipSync(f.bytes) } catch { problems.push(`${f.source}: not a zip file`); return null }
  const r = await read(members)
  if (!r.ok) { problems.push(...r.problems.map((p) => `${f.source}: ${p}`)); return null }
  return { source: f.source, pkg: r.package, members }
}

// makes the port's Lab Builder arenas and add-ons exactly these lists; nothing is written if any check fails
export async function installPackages(port: PortFolder, disc: StockDisc, engine: number, arenaFiles: PackageFile[], addonFiles: PackageFile[],
  progress: (stage: string, done: number, total: number) => void = () => {}): Promise<string[]> {
  const problems: string[] = []
  const isStock = (p: string) => disc.has(p)
  progress('Checking the packages', 0, 0)
  const arenas = (await Promise.all(arenaFiles.map((f) => load(f, (m) => readArena(m, { isStock }), problems)))).filter((a): a is Loaded<Arena> => !!a)
  const addons = (await Promise.all(addonFiles.map((f) => load(f, (m) => readAddon(m, { isStock }), problems)))).filter((a): a is Loaded<Addon> => !!a)
  if (arenaFiles.length > MAX_ARENAS) problems.push(`${arenaFiles.length} arenas: the port has room for ${MAX_ARENAS}`)

  const seen = new Set<string>()
  for (const a of arenas) { const k = a.pkg.internal_name.toLowerCase(); if (seen.has(k)) problems.push(`${a.source}: another arena is also ${a.pkg.internal_name}`); seen.add(k) }
  const ids = new Set(addons.map((a) => a.pkg.id))
  if (ids.size !== addons.length) problems.push('the same add-on is on the list twice')
  for (const p of [...arenas, ...addons]) if (p.pkg.requires_turlin > engine) problems.push(`${p.source}: needs Turlin Engine v${p.pkg.requires_turlin} (${engine ? `the port has v${engine}` : 'not found in the port'})`)
  for (const a of arenas) for (const id of a.pkg.addons) if (!ids.has(id)) problems.push(`${a.source}: needs the ${id} add-on: add it in Arena Lab`)

  // what each package writes, at its mods\ path
  const out = new Map<string, { owner: string; path: string; data: Uint8Array }>()
  const owned = new Map<string, string[]>()
  const claim = (owner: string, path: string, data: Uint8Array) => {
    const k = path.toLowerCase()
    const had = out.get(k)
    if (had) problems.push(`${path}: written by both ${had.owner} and ${owner}`)
    else out.set(k, { owner, path, data })
    owned.get(owner)!.push(path)
  }
  arenas.forEach((a, i) => {
    const list = arenaList(a.pkg.internal_name)
    owned.set(a.source, [])
    for (const f of a.pkg.files) claim(a.source, arenaPath(a.pkg, FIRST_STAGE + i, f.path), a.members[f.path])
    claim(a.source, list, new Uint8Array())
  })
  for (const a of addons) {
    owned.set(a.source, [])
    for (const f of a.pkg.files) claim(a.source, f.path, a.members[f.path])
    claim(a.source, addonList(a.pkg.id), new Uint8Array())
  }

  const joined = new Map<string, Uint8Array>()
  if (!problems.length) {
    progress('Joining add-ons with the game files', 0, 0)
    for (const a of addons) for (const j of a.pkg.joins) {
      try {
        const b = a.members[j.file]
        if (j.kind === 'global_xpr') joined.set('Bundles/global.xpr', joinGlobalXpr(joined.get('Bundles/global.xpr') ?? disc.entry('Bundles/global.xpr'), b))
        else {
          const patches = parseCutPatches(b)
          if (typeof patches === 'string') throw new LabError(patches)
          for (const p of patches) {
            if (joined.has(p.file)) throw new LabError(`${p.file} is already changed by another add-on`)
            joined.set(p.file, await joinCutPatch(disc.entry(p.file), p))
          }
        }
      } catch (e) {
        problems.push(`${a.source}: ${(e as Error).message}`)
      }
    }
  }
  owned.set(JOINS, [])
  for (const [p, d] of joined) claim(JOINS, p, d)
  if (joined.size) claim(JOINS, JOINS_LIST, new Uint8Array())

  // what Lab Builder wrote last time is ours to replace; everything else in mods stays
  const lists = [...await listed(port, 'Stages/', /\.files\.txt$/i), ...await listed(port, 'addons/', /\.files\.txt$/i)]
  const mine = new Map<string, string>()
  for (const l of lists) { mine.set(l.toLowerCase(), l); for (const p of lines(await port.read(`mods/${l}`).catch(() => null))) mine.set(p.toLowerCase(), p) }
  const chars = new Set<string>()
  for (const l of await listed(port, 'characters/', /\.files\.txt$/i)) for (const p of lines(await port.read(`mods/${l}`).catch(() => null))) chars.add(p.toLowerCase())
  const engineFiles = new Set(ENGINE_FILES.map((p) => p.toLowerCase()))
  const there = new Map<string, Set<string>>()
  const exists = async (p: string) => {
    const d = dirOf(p)
    if (!there.has(d)) there.set(d, new Set((await port.list(`mods/${d}`).catch(() => [])).map((n) => (d + n).toLowerCase())))
    return there.get(d)!.has(p.toLowerCase())
  }
  for (const [k, { owner, path }] of out) {
    if (engineFiles.has(k)) problems.push(`${owner}: ${path} is Turlin Engine's own file`)
    else if (chars.has(k)) problems.push(`${owner}: ${path} belongs to a character in the port`)
    else if (!mine.has(k) && await exists(path)) problems.push(`${owner}: mods/${path} is already in the port and Lab Builder did not put it there: remove it first`)
  }
  if (problems.length) throw new LabError(`Nothing was installed:\n${problems.map((p) => `• ${p}`).join('\n')}`)

  const listOf = (owner: string, list: string, head: string) => { const e = out.get(list.toLowerCase()); if (e) e.data = listFile(head, owned.get(owner)!) }
  arenas.forEach((a) => listOf(a.source, arenaList(a.pkg.internal_name), `files Lab Builder wrote into mods for the arena ${a.pkg.display_name} (${a.source})`))
  for (const a of addons) listOf(a.source, addonList(a.pkg.id), `files Lab Builder wrote into mods for the add-on ${a.pkg.display_name} (${a.source})`)
  listOf(JOINS, JOINS_LIST, 'files Lab Builder made from the game disc for the add-ons')

  const names = [...arenas, ...addons].flatMap((a) => owned.get(a.source)!).concat(owned.get(JOINS)!)
  for (const [i, p] of names.entries()) {
    progress('Writing to the port', i, names.length)
    await port.write(`mods/${p}`, out.get(p.toLowerCase())!.data)
  }
  const now = new Set(names.map((p) => p.toLowerCase()))
  let removed = 0
  for (const [k, p] of mine) if (!now.has(k)) { await port.remove(`mods/${p}`).catch(() => {}); removed++ }

  const notes = [`${arenas.length} arena${arenas.length === 1 ? '' : 's'} and ${addons.length} add-on${addons.length === 1 ? '' : 's'} in the port${arenas.length ? `: stage slots ${FIRST_STAGE}-${FIRST_STAGE + arenas.length - 1}` : ''}.`]
  if (removed) notes.push(`removed ${removed} file${removed === 1 ? '' : 's'} an earlier install wrote that this one does not need`)
  return notes
}