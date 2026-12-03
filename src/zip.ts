/** Small ZIP writer using stored entries (no compression or external dependency). */
export function createZip(files: { name: string; content: string }[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const table = Uint32Array.from({ length: 256 }, (_, value) => {
    let crc = value;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    return crc >>> 0;
  });
  const names = new Set<string>();
  const entries = files.map(file => {
    if (!file.name || /[\\/]/.test(file.name) || names.has(file.name)) throw new Error('ZIP entries need unique plain file names.');
    names.add(file.name);
    const name = encoder.encode(file.name), data = encoder.encode(file.content);
    if (name.length > 65535 || data.length > 0xffffffff) throw new Error('ZIP entry is too large.');
    let crc = 0xffffffff;
    for (const byte of data) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
    return { name, data, crc: (crc ^ 0xffffffff) >>> 0, offset: 0 };
  });
  const size = entries.reduce((sum, entry) => sum + 30 + 46 + 2 * entry.name.length + entry.data.length, 22);
  if (entries.length > 65535 || size > 0xffffffff) throw new Error('ZIP exceeds the supported size.');
  const result = new Uint8Array(size), view = new DataView(result.buffer);
  let offset = 0;
  const u16 = (value: number) => { view.setUint16(offset, value, true); offset += 2; };
  const u32 = (value: number) => { view.setUint32(offset, value, true); offset += 4; };
  const bytes = (data: Uint8Array) => { result.set(data, offset); offset += data.length; };
  for (const entry of entries) {
    entry.offset = offset;
    u32(0x04034b50); u16(20); u16(0x0800); u16(0); u16(0); u16(33); // UTF-8; 1980-01-01
    u32(entry.crc); u32(entry.data.length); u32(entry.data.length); u16(entry.name.length); u16(0);
    bytes(entry.name); bytes(entry.data);
  }
  const centralStart = offset;
  for (const entry of entries) {
    u32(0x02014b50); u16(20); u16(20); u16(0x0800); u16(0); u16(0); u16(33);
    u32(entry.crc); u32(entry.data.length); u32(entry.data.length); u16(entry.name.length);
    u16(0); u16(0); u16(0); u16(0); u32(0); u32(entry.offset); bytes(entry.name);
  }
  const centralSize = offset - centralStart;
  u32(0x06054b50); u16(0); u16(0); u16(entries.length); u16(entries.length);
  u32(centralSize); u32(centralStart); u16(0);
  return result;
}
