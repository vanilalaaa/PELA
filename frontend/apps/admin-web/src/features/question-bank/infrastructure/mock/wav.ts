/** WAV ngắn (tiếng bíp) làm audio giả: đủ để `<audio>` phát được trong dev; không phải giọng thật. */
let cached: string | null = null

export function beepDataUri(): string {
  if (cached) return cached
  const sampleRate = 8000
  const samples = 4000 // 0,5 giây
  const data = new Uint8Array(samples)
  for (let i = 0; i < samples; i++) data[i] = 128 + Math.round(40 * Math.sin((2 * Math.PI * 440 * i) / sampleRate) * (1 - i / samples))
  const header = new ArrayBuffer(44)
  const v = new DataView(header)
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  text(36, 'data')
  v.setUint32(40, samples, true)
  const bytes = new Uint8Array(44 + samples)
  bytes.set(new Uint8Array(header), 0)
  bytes.set(data, 44)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  cached = `data:audio/wav;base64,${btoa(bin)}`
  return cached
}
