export function checkImage(bytes: Uint8Array, limit: number) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (i: number, n: number) => String.fromCharCode(...bytes.subarray(i, i + n))
  let w = 0,
    h = 0
  if (v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && tag(12, 4) === 'IHDR') {
    w = v.getUint32(16)
    h = v.getUint32(20)
    for (let i = 8; i + 12 <= bytes.length; i += v.getUint32(i) + 12)
      if (tag(i + 4, 4) === 'acTL') throw Error()
  } else if (v.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 9 < bytes.length && bytes[i] === 255;) {
      if (bytes[i + 1] === 255) {
        i++
        continue
      }
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(bytes[i + 1])) {
        h = v.getUint16(i + 5)
        w = v.getUint16(i + 7)
        break
      }
      i += v.getUint16(i + 2) + 2
    }
  } else if (tag(0, 4) === 'RIFF' && tag(8, 4) === 'WEBP') {
    const kind = tag(12, 4)
    if (kind === 'VP8X' && !(bytes[20] & 2)) {
      w = (v.getUint32(24, true) & 0xffffff) + 1
      h = (v.getUint32(27, true) & 0xffffff) + 1
    } else if (kind === 'VP8L') {
      const n = v.getUint32(21, true)
      w = (n & 16383) + 1
      h = ((n >>> 14) & 16383) + 1
    } else if (kind === 'VP8 ') {
      w = v.getUint16(26, true) & 16383
      h = v.getUint16(28, true) & 16383
    }
  } else if (limit > 2048) {
    if (['GIF87a', 'GIF89a'].includes(tag(0, 6))) {
      w = v.getUint16(6, true)
      h = v.getUint16(8, true)
    } else if (tag(0, 2) === 'BM') {
      w = v.getUint32(18, true)
      h = Math.abs(v.getInt32(22, true))
    } else if (tag(4, 8) === 'ftypavif') {
      for (let i = 12; i + 16 <= Math.min(bytes.length, 1048576); i++)
        if (v.getUint32(i) === 0x69737065) {
          w = Math.max(w, v.getUint32(i + 8))
          h = Math.max(h, v.getUint32(i + 12))
        }
    }
  }
  if (!w || !h || w > limit || h > limit || w * h > 48000000) throw Error()
}
