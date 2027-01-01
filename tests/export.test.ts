import { readFileSync } from 'node:fs'
import { encode, writeDsp } from '@nemesismods/imperfectlab-core/audio/dspadpcm'
import { ImageDisc } from '@nemesismods/imperfectlab-core/game/disc'
import { GameSource } from '@nemesismods/imperfectlab-core/game/source'
import { load } from '@nemesismods/imperfectlab-core/package/imperfect'
import { XboxDisc } from '@nemesismods/imperfectlab-core/xbox/disc'
import { describe, expect, it } from 'vitest'
import { exportRecomp } from '../src/recomp/export'
import { CHARACTER, fileReader, ISO, str, XBOX } from './helpers'

describe.skipIf(!ISO || !XBOX || !CHARACTER)('Xbox Recomp export', () => {
  it('writes a self-contained character that lists every file it wrote', () => {
    const c = load(readFileSync(CHARACTER!))
    const ex = exportRecomp(new GameSource(new ImageDisc(fileReader(ISO!), ISO!)), new XboxDisc(fileReader(XBOX!)), [c])
    const I = c.internalName
    const info = str(ex.files.get(`characters/${I}.character`))
    expect(info).toMatch(new RegExp(`^NAME ${c.displayName}$`, 'm'))
    expect(info).toMatch(/^STATS /m)
    const listed = str(ex.files.get(`characters/${I}.files.txt`)).split(/\r\n/).filter((l) => l && !l.startsWith('#'))
    expect(new Set(listed)).toEqual(new Set([...ex.files.keys()].filter((p) => p !== 'characters/impersonate.bin')))
    expect([...ex.files.keys()].some((p) => /^Bundles\/.+\.nmb$/i.test(p))).toBe(true)
    expect([...ex.files.keys()].some((p) => /^Bundles\/.+\.xpr$/i.test(p))).toBe(true)
    expect([...ex.files.keys()].some((p) => /^Misc\/(Global\.not|game\.nfx)$/i.test(p))).toBe(false)
  })

  it("brings an own selection sound along, or the number of one of the game's", () => {
    const c = load(readFileSync(CHARACTER!)), I = c.internalName
    const source = new GameSource(new ImageDisc(fileReader(ISO!), ISO!)), xbox = new XboxDisc(fileReader(XBOX!))
    c.ui.ready_voice = 'sounds/hello.dsp'
    c.files.set('sounds/hello.dsp', writeDsp({ ...encode(new Int16Array(2400)), rate: 24000, loop: null, loopContext: { ps: 0, hist1: 0, hist2: 0 } }))
    const own = exportRecomp(source, xbox, [c])
    expect(own.files.get(`characters/${I}_voice.ima`)).toHaveLength(12 + Math.ceil(2400 / 64) * 36)
    expect(str(own.files.get(`characters/${I}.character`))).not.toMatch(/^VOICE/m)
    expect(str(own.files.get(`characters/${I}.files.txt`))).toContain(`characters/${I}_voice.ima`)
    expect(own.notes.filter((n) => /SFX_FE/i.test(n))).toEqual([])
    c.ui.ready_voice = 'FE_SFX_OHM'
    c.files.delete('sounds/hello.dsp')
    const game = exportRecomp(source, xbox, [c])
    expect(str(game.files.get(`characters/${I}.character`))).toMatch(/^VOICE 44$/m)
    expect(game.files.has(`characters/${I}_voice.ima`)).toBe(false)
  })
})