/** A minimal zip: files stored without compression, enough to share a trek as one file. */
export type Entry = { name: string; data: Uint8Array };

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const record = (fields: [2 | 4, number][]) => {
  const out = new Uint8Array(fields.reduce((n, [size]) => n + size, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return out;
};

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const UTF8 = 0x0800;

export function zip(entries: Entry[]): Uint8Array {
  const files: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const label = encoder.encode(name);
    const sizes: [2 | 4, number][] = [[4, crc32(data)], [4, data.length], [4, data.length], [2, label.length], [2, 0]];
    const local = concat([record([[4, 0x04034b50], [2, 20], [2, UTF8], [2, 0], [4, 0], ...sizes]), label, data]);
    index.push(concat([
      record([[4, 0x02014b50], [2, 20], [2, 20], [2, UTF8], [2, 0], [4, 0], ...sizes, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]),
      label,
    ]));
    files.push(local);
    offset += local.length;
  }
  const directory = concat(index);
  const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, directory.length], [4, offset], [2, 0]]);
  return concat([...files, directory, end]);
}

/** Throws on anything it can't read in full, including compressed entries. */
export function unzip(data: Uint8Array): Entry[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const out: Entry[] = [];
  let at = 0;
  while (at + 30 <= data.length && view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const crc = view.getUint32(at + 14, true);
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const start = at + 30 + nameLength + view.getUint16(at + 28, true);
    if (method !== 0 || view.getUint16(at + 6, true) & 8 || start + size > data.length) throw new Error('unsupported-zip');
    const body = data.slice(start, start + size);
    if (crc32(body) !== crc) throw new Error('damaged-zip');
    out.push({ name: decoder.decode(data.subarray(at + 30, at + 30 + nameLength)), data: body });
    at = start + size;
  }
  if (!out.length) throw new Error('not-zip');
  return out;
}
