import { decode, readDsp } from '@nemesismods/imperfectlab-core/audio/dspadpcm'
import { MAX_VOICE_SECONDS } from '@nemesismods/imperfectlab-core/package/imperfect'
import { imaEncode } from '@nemesismods/imperfectlab-core/xbox/abk'

// A character's own selection sound for Turlin Engine: 'VOC1', u32 samples, u32 rate, mono Xbox IMA blocks
export function voiceData(dsp: Uint8Array): Uint8Array {
  const d = readDsp(dsp, MAX_VOICE_SECONDS), ima = imaEncode(decode(d))
  const out = new Uint8Array(12 + ima.length), v = new DataView(out.buffer)
  out.set([0x56, 0x4f, 0x43, 0x31])
  v.setUint32(4, d.samples, true)
  v.setUint32(8, d.rate, true)
  out.set(ima, 12)
  return out
}
