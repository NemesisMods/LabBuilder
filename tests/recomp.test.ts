import { encode, writeDsp } from '@nemesismods/imperfectlab-core/audio/dspadpcm'
import { dolFeatures } from '@nemesismods/imperfectlab-core/build/features'
import { clothPreset, defaultCel, defaultGrenade, defaultGun, defaultLaser, newCharacter, newMaterial } from '@nemesismods/imperfectlab-core/package/imperfect'
import { imaDecode } from '@nemesismods/imperfectlab-core/xbox/abk'
import { describe, expect, it } from 'vitest'
import { burstLine, grenadeLines, pierceLines, propsLines, pullLines, wallLines } from '../src/recomp/export'
import { bloodLines, bloodNumber } from '../src/recomp/blood'
import { engineVersion, findXboxImage, install } from '../src/recomp/install'
import { limits, unsupported } from '../src/recomp/target'
import { voiceData } from '../src/recomp/voice'
import { ascii, MemoryFolder, str } from './helpers'

describe('Xbox Recomp', () => {
  it('lists the main.dol features Turlin Engine does not have yet', () => {
    const c = newCharacter()
    expect(unsupported(c)).toEqual([])
    c.baseMoves = { air_throw: true, throw_return: true, shield_throw: { return: 'fly_back' } }
    c.gameplay = { energy_regen: 0, glide: true, wall_run_up: false, wall_dive_range: 11.2 }
    c.grenade = defaultGrenade(59)
    c.zButton = { stealth: null, costume: null, stats: null, size: null, bullet: null, gun: { ...defaultGun('right'), burst: { pellets: 7, spread: 10, cooldown: 5 } }, laser: null, impersonate: null, requires: {} }
    expect(unsupported(c)).toEqual([])
  })

  it("writes a burst gun's .burst line, with the reload clip's seconds", () => {
    const c = newCharacter()
    expect(burstLine(c)).toBeNull()
    c.zButton = { stealth: null, costume: null, stats: null, size: null, bullet: null, gun: { ...defaultGun('right'), burst: { pellets: 7, spread: 10, cooldown: 5 } }, laser: null, impersonate: null, requires: {} }
    expect(burstLine(c)).toBe('pellets 7 spread 10 cooldown 5')
    c.zButton.gun!.cutscenes = true
    expect(burstLine(c)).toBe('pellets 7 spread 10 cooldown 5 cutscene 1')
    const { burst, ...plain } = c.zButton.gun!
    c.zButton.gun = plain
    expect(burstLine(c)).toBe('pellets 1 cutscene 1')
    c.zButton.gun = { ...plain, burst, cutscenes: undefined }
    c.zButton.gun!.burst!.reload = { file: 'animations/reload.glb', clip: 'reload' }
    expect(() => burstLine(c)).toThrow(/reload clip/)
  })

  it('writes an own selection sound as Xbox ADPCM', () => {
    const rate = 24000, tone = Int16Array.from({ length: 12000 }, (_, i) => Math.round(8000 * Math.sin(2 * Math.PI * 440 * i / rate)))
    const out = voiceData(writeDsp({ ...encode(tone), rate, loop: null, loopContext: { ps: 0, hist1: 0, hist2: 0 } })), v = new DataView(out.buffer)
    expect(str(out.subarray(0, 4))).toBe('VOC1')
    expect([v.getUint32(4, true), v.getUint32(8, true)]).toEqual([tone.length, rate])
    expect(out).toHaveLength(12 + Math.ceil(tone.length / 64) * 36)
    const back = imaDecode(out.subarray(12), tone.length)
    expect(back.reduce((n, x, i) => n + Math.abs(x - tone[i]), 0) / back.length).toBeLessThan(300)
  })

  it('writes .props lines, one per held motion (in its own hand) and grip', () => {
    const k = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0.1, 0.2, 0.3]
    const lines = propsLines({
      internal: 'Synth', nodes: 66, props: [{ bone: 40, hand: 27, anchor: 65, bind: [0.1, -0.1, 1.4], k }],
      lines: [{ prop: 0, motion: 47, grip: null }, { prop: 0, motion: 179, grip: 0 }, { prop: 0, motion: 162, grip: 0, hand: 47 }], grips: [k],
    })
    expect(lines).toEqual([
      'prop 40 27 47 65 0.1 -0.1 1.4 1 0 0 0 1 0 0 0 1 0.1 0.2 0.3',
      'prop 40 27 179 65 0.1 -0.1 1.4 1 0 0 0 1 0 0 0 1 0.1 0.2 0.3',
      'prop 40 47 162 65 0.1 -0.1 1.4 1 0 0 0 1 0 0 0 1 0.1 0.2 0.3',
      'grip 40 179 1 0 0 0 1 0 0 0 1 0.1 0.2 0.3',
      'grip 40 162 1 0 0 0 1 0 0 0 1 0.1 0.2 0.3',
    ])
  })

  it(".props pierce lines name the shot's templates", () => {
    expect(pierceLines({ internal: 'Synth', pierce: ['proj_Synth0', 'proj_Synth1'] })).toEqual(['pierce proj_Synth0', 'pierce proj_Synth1'])
    expect(pierceLines({ internal: 'Synth', pierce: [] })).toEqual([])
    expect(pierceLines(undefined)).toEqual([])
  })

  it('writes .props wall lines for a character on walls', () => {
    const c = newCharacter()
    c.base = 'daredevil'
    expect(wallLines(c)).toEqual([])
    c.gameplay = { wall_run_up: false, wall_dive_range: 11.2 }
    expect(wallLines(c)).toEqual(['nowallup', 'walldive 11.2'])
    c.base = 'spiderman'
    expect(wallLines(c)).toEqual(['walldive 11.2'])
    c.base = 'thing'
    expect(wallLines(c)).toEqual([])
  })

  it('writes the .props line of a stretched ranged pickup', () => {
    expect(pullLines(undefined)).toEqual([])
    const arm = { internal: 'Synth', bone: 26, hand: 1, ground: true, fly: true }
    expect(pullLines({ ...arm, stay: null })).toEqual(['pull 26 1 3 -1'])
    expect(pullLines({ ...arm, stay: { bone: 39, ground: true, fly: false } })).toEqual(['pull 26 1 7 39'])
    expect(pullLines({ ...arm, ground: false, stay: { bone: 39, ground: false, fly: true } })).toEqual(['pull 26 1 10 39'])
    const c = newCharacter()
    c.base = 'magneto'
    c.moveReach = { WirePull: {} }
    expect(dolFeatures(c)).toEqual(['range_pull'])
    expect(unsupported(c)).toEqual([])
  })

  it('writes .blood lines, and the nearest of the blood add-on\'s colors', () => {
    const one = new Map([['clawFlesh', 'ib_a'], ['clawThng', 'ib_b']]), two = new Map([['clawFlesh', 'ib_c'], ['clawThng', 'ib_d']])
    expect(bloodLines({ internal: 'Synth', copies: [one, two] })).toEqual(['clawFlesh ib_a ib_c', 'clawThng ib_b ib_d'])
    const near = { '#FF0000': 0, '#30A010': 1, '#FF8000': 2, '#0000FF': 3, '#400000': 4, '#30A01000': 5, '#00FF00': 6, '#A020F0': 7 }
    for (const [color, n] of Object.entries(near)) expect([color, bloodNumber(color)]).toEqual([color, n])
    const c = newCharacter()
    c.blood = { color: '#30A010', alt_color: '#A020F0' }
    expect(unsupported(c)).toEqual([])
    expect(limits(c)).toEqual(["with the blood add-on, the blood is the nearest of the add-on's own colors"])
  })

  it('supports enhanced cloth', () => {
    const c = newCharacter()
    c.cloth = { pieces: [clothPreset('cape')] }
    expect(dolFeatures(c)).toEqual(['cloth_depth', 'cloth_body'])
    expect(unsupported(c)).toEqual([])
    expect(limits(c)).toEqual([])
  })

  it('supports cel shading', () => {
    const c = newCharacter()
    c.materials = [newMaterial(0, 'skin')]
    c.cel = defaultCel()
    expect(dolFeatures(c)).toEqual(['cel'])
    expect(unsupported(c)).toEqual([])
    expect(limits(c)).toEqual([])
  })

  it('writes .grenade lines: bone, fuse, and each throw', () => {
    const lines = grenadeLines({ internal: 'Synth', explosion: 'exp_SynthGrenade', bone: 59, nodes: 60, fuse: 3000, throws: [{ motion: 0x33, ms: 500 }, { motion: 0x3b, ms: 138.67 }] })
    expect(lines).toEqual(['bone 59', 'fuse 3000', 'throw 51 500', 'throw 59 139'])
  })

  it('notes how supported features differ on Xbox Recomp', () => {
    const c = newCharacter()
    expect(limits(c)).toEqual([])
    c.zButton = { stealth: null, costume: null, stats: null, size: null, bullet: null, gun: null, laser: defaultLaser(), impersonate: null, requires: {} }
    expect(limits(c)).toEqual(['the laser beam stops at breakable props without breaking them'])
  })

  it('finds the Xbox image and the engine version', async () => {
    const port = new MemoryFolder()
    await expect(findXboxImage(port)).rejects.toThrow(/assets/)
    port.files.set('assets/game.xiso.iso', new Uint8Array(1))
    expect(await findXboxImage(port)).toBe('assets/game.xiso.iso')
    expect(await engineVersion(port)).toBe(0)
    port.files.set('logs/roster.log', ascii('roster extension v46\r\n'))
    expect(await engineVersion(port)).toBe(46)
    port.files.set('MarvelNemesis.dll', ascii('MZ....roster extension v49 ...'))
    expect(await engineVersion(port)).toBe(49)
  })

  it('installs a character, drops what its last build wrote and no longer needs, and keeps the order', async () => {
    const port = new MemoryFolder()
    port.files.set('mods/characters/order.txt', ascii('# order\r\nOther\r\n'))
    port.files.set('mods/characters/Other.character', ascii('NAME OTHER'))
    const first = new Map([['characters/Synth.character', ascii('a')], ['Bundles/Synth.nmb', ascii('b')], ['Bundles/Synth_old.nnb', ascii('c')], ['characters/Synth.files.txt', ascii('characters/Synth.character\r\nBundles/Synth.nmb\r\nBundles/Synth_old.nnb\r\n')]])
    await install(port, { files: first, notes: [] })
    expect(port.files.has('mods/Bundles/Synth_old.nnb')).toBe(true)
    const second = new Map([['characters/Synth.character', ascii('a2')], ['Bundles/Synth.nmb', ascii('b')], ['characters/Synth.files.txt', ascii('characters/Synth.character\r\nBundles/Synth.nmb\r\n')]])
    const notes = await install(port, { files: second, notes: [] })
    expect(port.files.has('mods/Bundles/Synth_old.nnb')).toBe(false)
    expect(port.files.has('mods/characters/Other.character')).toBe(true)
    expect(notes.join()).toMatch(/removed 1 file/)
    expect(str(port.files.get('mods/characters/order.txt')).split(/\r\n/).filter((l) => l && !l.startsWith('#'))).toEqual(['Other', 'Synth'])
  })
})