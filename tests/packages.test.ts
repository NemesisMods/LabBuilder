import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dxt1Format, readXpr, texBytes, writeXpr } from '@nemesismods/imperfectlab-core/xbox/xpr'
import { XboxDisc } from '@nemesismods/imperfectlab-core/xbox/disc'
import { manifestFiles, type Members } from '@nemesismods/workspace'
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { installPackages, type PackageFile } from '../src/recomp/packages'
import type { StockDisc } from '../src/recomp/joins'
import { ascii, fileReader, MemoryFolder, str, XBOX } from './helpers'

const PACKAGES = process.env.LABBUILDER_PACKAGES

async function sha(b: Uint8Array) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b as Uint8Array<ArrayBuffer>)), (x) => x.toString(16).padStart(2, '0')).join('')
}

async function pack(source: string, format: string, head: string, meta: object, files: Members, extra: object = {}): Promise<PackageFile> {
  const manifest = { format, version: 1, [head]: meta, files: await manifestFiles(files), ...extra }
  return { source, bytes: zipSync({ 'manifest.json': ascii(JSON.stringify(manifest)), ...files }) }
}

function arena(name: string, opts: { cams?: string[]; addons?: string[]; extra?: Members; requires?: number } = {}) {
  const cams = opts.cams ?? [`mp_${name.toLowerCase()}_cam_1.cut`]
  const stage = [`TEXT\t${name.toUpperCase()}`, `PREVIEW\t${name}_preview.big`, `LOADPIC\t${name}_load.big`, `THUMB\t${name}_thumb.xtile`,
    `MISSION\tMP_${name}\t${name}\t${name}_MP`, `LOADSCREEN\t${name}`, ...cams.map((c) => `INTRO\t${c}`), 'ENDMISSION'].join('\r\n')
  const files: Members = {
    [`Stages/${name}.stage`]: ascii(stage), [`Stages/${name}_preview.big`]: ascii('p'), [`Stages/${name}_load.big`]: ascii('l'), [`Stages/${name}_thumb.xtile`]: ascii('t'),
    [`Bundles/${name}_MP.nmb`]: ascii(name), ...Object.fromEntries(cams.map((c) => [`Cutscenes/${c}`, ascii(c)])), ...opts.extra,
  }
  return pack(`${name}.imperfectarena`, 'imperfectarena', 'arena', { internal_name: name, display_name: name.toUpperCase(), author: 'T', requires_turlin: opts.requires ?? 190, addons: opts.addons ?? [] }, files)
}

const tex = (name: string, fill: number) => { const format = dxt1Format(4, 4, 1); return { name, format, data: new Uint8Array(texBytes(format)).fill(fill) } }
const GLOBAL = writeXpr([tex('hud_a', 1), tex('blood_old', 2)])
const CUT = Uint8Array.from({ length: 64 }, (_, i) => i)

class Disc implements StockDisc {
  files = new Map<string, Uint8Array>([['bundles/global.xpr', GLOBAL], ['cutscenes/fm_dd_male_1.cut', CUT], ['cutscenes/mp_ppd_cam_1.cut', ascii('stock cam')]])
  has(p: string) { return this.files.has(p.toLowerCase()) }
  entry(p: string) { return this.files.get(p.toLowerCase())! }
}

async function blood(stock = CUT) {
  const result = new Uint8Array([...stock.subarray(0, 4), 0xf0, ...stock.subarray(5, 10), 0, 1, ...stock.subarray(10)])
  const patches = { 'fm_dd_male_1.cut': { file: 'Cutscenes/fm_dd_male_1.cut', stock: await sha(stock), result: await sha(result), hunks: [[4, 1, 'f0'], [10, 0, '0001']] } }
  const files: Members = {
    'turlin_blood.nfx': ascii('; blood'), 'characters/zz_turlin_blood.nsa': ascii('; mats'),
    'addons/blood/pictures.xpr': writeXpr([tex('blood_old', 7), tex('blood_new', 8)]), 'addons/blood/cut_patches.json': ascii(JSON.stringify(patches)),
  }
  const joins = [{ kind: 'global_xpr', file: 'addons/blood/pictures.xpr' }, { kind: 'cut_patch', file: 'addons/blood/cut_patches.json' }]
  return { pkg: await pack('Blood.imperfectaddon', 'imperfectaddon', 'addon', { id: 'blood', display_name: 'Blood', author: 'T', requires_turlin: 190 }, files, { joins }), result }
}
const chairs = () => pack('Chairs.imperfectaddon', 'imperfectaddon', 'addon', { id: 'chairs', display_name: 'Chairs', author: 'T', requires_turlin: 190 }, { 'turlin_chairkit.bin': ascii('kit') })

const mods = (port: MemoryFolder) => [...port.files.keys()].filter((k) => k.startsWith('mods/')).map((k) => k.slice(5)).sort()
const refusal = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as Error).message } return '' }

describe('arenas and add-ons', () => {
  it('installs arenas in list order with their add-ons and joins', async () => {
    const port = new MemoryFolder()
    const b = await blood()
    const notes = await installPackages(port, new Disc(), 190, [await arena('Roof', { addons: ['chairs'], extra: { 'Stages/Roof_overlayENG.xsh': ascii('o') } }), await arena('Dock')], [await chairs(), b.pkg])
    expect(notes[0]).toBe('2 arenas and 2 add-ons in the port: stage slots 8-9.')
    expect(mods(port)).toEqual([
      'Bundles/Dock_MP.nmb', 'Bundles/Roof_MP.nmb', 'Bundles/global.xpr', 'Cutscenes/fm_dd_male_1.cut', 'Cutscenes/mp_dock_cam_1.cut', 'Cutscenes/mp_roof_cam_1.cut',
      'Stages/08_Roof.stage', 'Stages/08_Roof_overlayENG.xsh', 'Stages/09_Dock.stage', 'Stages/Dock.files.txt', 'Stages/Dock_load.big', 'Stages/Dock_preview.big', 'Stages/Dock_thumb.xtile',
      'Stages/Roof.files.txt', 'Stages/Roof_load.big', 'Stages/Roof_preview.big', 'Stages/Roof_thumb.xtile',
      'addons/_joins.files.txt', 'addons/blood.files.txt', 'addons/blood/cut_patches.json', 'addons/blood/pictures.xpr', 'addons/chairs.files.txt',
      'characters/zz_turlin_blood.nsa', 'turlin_blood.nfx', 'turlin_chairkit.bin',
    ])
    expect(port.files.get('mods/Cutscenes/fm_dd_male_1.cut')).toEqual(b.result)
    expect(readXpr(port.files.get('mods/Bundles/global.xpr')!).map((t) => [t.name, t.data[0]])).toEqual([['hud_a', 1], ['blood_old', 7], ['blood_new', 8]])
    expect(str(port.files.get('mods/addons/_joins.files.txt')).split('\r\n').slice(1, -1)).toEqual(['Bundles/global.xpr', 'Cutscenes/fm_dd_male_1.cut', 'addons/_joins.files.txt'])
  })

  it('reorders, and removes what is no longer on the lists', async () => {
    const port = new MemoryFolder()
    const b = await blood()
    await installPackages(port, new Disc(), 190, [await arena('Roof'), await arena('Dock')], [b.pkg])
    const notes = await installPackages(port, new Disc(), 190, [await arena('Dock')], [])
    expect(mods(port)).toEqual(['Bundles/Dock_MP.nmb', 'Cutscenes/mp_dock_cam_1.cut', 'Stages/08_Dock.stage', 'Stages/Dock.files.txt', 'Stages/Dock_load.big', 'Stages/Dock_preview.big', 'Stages/Dock_thumb.xtile'])
    expect(notes[1]).toMatch(/^removed 16 files/)
  })

  it('refuses conflicts and writes nothing', async () => {
    const port = new MemoryFolder()
    port.files.set('mods/characters/Synth.files.txt', ascii('# x\r\nBundles/Synth_MP.nmb\r\n'))
    port.files.set('mods/Bundles/Loose_MP.nmb', ascii('by hand'))
    const msg = await refusal(installPackages(port, new Disc(), 189, [
      await arena('Ring', { cams: ['mp_shared_cam_1.cut'], addons: ['chairs'] }),
      await arena('Tower', { cams: ['mp_shared_cam_1.cut'] }),
      await arena('Synth'),
      await arena('Loose'),
      await arena('Old', { cams: ['mp_ppd_cam_1.cut'] }),
    ], []))
    expect(msg.split('\n')).toEqual([
      'Nothing was installed:',
      '• Old.imperfectarena: Cutscenes/mp_ppd_cam_1.cut: replaces a file on the game disc',
      '• Ring.imperfectarena: needs Turlin Engine v190 (the port has v189)',
      '• Tower.imperfectarena: needs Turlin Engine v190 (the port has v189)',
      '• Synth.imperfectarena: needs Turlin Engine v190 (the port has v189)',
      '• Loose.imperfectarena: needs Turlin Engine v190 (the port has v189)',
      '• Ring.imperfectarena: needs the chairs add-on: add it in Arena Lab',
      '• Cutscenes/mp_shared_cam_1.cut: written by both Ring.imperfectarena and Tower.imperfectarena',
      '• Synth.imperfectarena: Bundles/Synth_MP.nmb belongs to a character in the port',
      '• Loose.imperfectarena: mods/Bundles/Loose_MP.nmb is already in the port and Lab Builder did not put it there: remove it first',
    ])
    expect(mods(port)).toEqual(['Bundles/Loose_MP.nmb', 'characters/Synth.files.txt'])
  })

  it('refuses an add-on made for another release of the game', async () => {
    const b = await blood(Uint8Array.of(9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9))
    const msg = await refusal(installPackages(new MemoryFolder(), new Disc(), 190, [], [b.pkg]))
    expect(msg).toContain("Blood.imperfectaddon: the game's Cutscenes/fm_dd_male_1.cut is not the one this add-on was made for")
  })

  it.skipIf(!PACKAGES || !XBOX)('installs every package in LABBUILDER_PACKAGES', async () => {
    const all = readdirSync(PACKAGES!).filter((f) => /\.imperfect(arena|addon)$/i.test(f)).map((f) => ({ source: f, bytes: readFileSync(join(PACKAGES!, f)) }))
    const port = new MemoryFolder()
    const notes = await installPackages(port, new XboxDisc(fileReader(XBOX!)), 190, all.filter((f) => /arena$/i.test(f.source)), all.filter((f) => /addon$/i.test(f.source)))
    console.log(notes.join('\n'))
    expect(mods(port).length).toBeGreaterThan(0)
  }, 300000)
})