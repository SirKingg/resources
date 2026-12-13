// Reads a .zip's list of entries, and one entry's bytes, without unpacking the rest. Runs in a Cloudflare Worker
// and in Node (tests): only Uint8Array, DataView and DecompressionStream. No ZIP64, no encryption: refused.

const EOCD = 0x06054b50, CEN = 0x02014b50, LOC = 0x04034b50;

export class ZipError extends Error {}

/** The entries of `buf` (a Uint8Array): { name, method, csize, usize, offset, flags, symlink, dir }. */
export function entries(buf) {
  if (!(buf instanceof Uint8Array)) throw new ZipError("not bytes");
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // The end record is in the last 22 + 65535 bytes (its comment may be that long).
  let end = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 65535; i--) {
    if (dv.getUint32(i, true) === EOCD) { end = i; break; }
  }
  if (end < 0) throw new ZipError("not a zip (no end record)");
  const count = dv.getUint16(end + 10, true);
  const size = dv.getUint32(end + 12, true);
  const start = dv.getUint32(end + 16, true);
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) throw new ZipError("ZIP64 is not supported");
  if (start + size > end) throw new ZipError("the central directory is outside the file");
  const out = [];
  let p = start;
  const dec = new TextDecoder("utf-8", { fatal: false });
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || dv.getUint32(p, true) !== CEN) throw new ZipError("broken central directory");
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const usize = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const madeBy = dv.getUint16(p + 4, true) >> 8;
    const ext = dv.getUint32(p + 38, true);
    const offset = dv.getUint32(p + 42, true);
    if (csize === 0xffffffff || usize === 0xffffffff || offset === 0xffffffff) throw new ZipError("ZIP64 is not supported");
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    // Unix mode in the high half of the external attributes when made on Unix (3) or macOS (19).
    const mode = (madeBy === 3 || madeBy === 19) ? (ext >>> 16) & 0xf000 : 0;
    out.push({ name, method, csize, usize, offset, flags, symlink: mode === 0xa000, dir: name.endsWith("/") });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** The bytes of entry `e` of `buf`, unpacked (stored or deflate), at most `limit` bytes. */
export async function read(buf, e, limit = 1 << 20) {
  if (e.flags & 1) throw new ZipError(`${e.name}: encrypted`);
  if (e.usize > limit) throw new ZipError(`${e.name}: over ${limit} bytes`);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (e.offset + 30 > buf.length || dv.getUint32(e.offset, true) !== LOC) throw new ZipError(`${e.name}: broken local header`);
  const at = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  const data = buf.subarray(at, at + e.csize);
  if (data.length !== e.csize) throw new ZipError(`${e.name}: cut short`);
  if (e.method === 0) return data.slice();
  if (e.method !== 8) throw new ZipError(`${e.name}: compression method ${e.method} is not supported`);
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const parts = [];
  let total = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); throw new ZipError(`${e.name}: over ${limit} bytes`); }
    parts.push(value);
  }
  const outBuf = new Uint8Array(total);
  let o = 0;
  for (const part of parts) { outBuf.set(part, o); o += part.length; }
  return outBuf;
}
