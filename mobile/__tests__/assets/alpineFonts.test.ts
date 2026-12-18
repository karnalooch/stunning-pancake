import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DIR = path.resolve(__dirname, '../../assets/fonts');

const EXPECTED = [
  {
    file: 'InstrumentSans-Regular.ttf',
    bytes: 68028,
    sha256: 'a22cb26e48fd79bcb01bf2fc92d36785474dce36d9c544ab0a8868c2657c4a87',
    postScript: 'InstrumentSans-Regular',
    weight: 400,
  },
  {
    file: 'InstrumentSans-Bold.ttf',
    bytes: 68084,
    sha256: '444f85bf1c4b0e1ce1ca624f6be54bcd832207714ccaf4ea99ee531341683bdf',
    postScript: 'InstrumentSans-Bold',
    weight: 700,
  },
];

function tables(buf: Buffer): Record<string, { off: number; len: number }> {
  const n = buf.readUInt16BE(4);
  const out: Record<string, { off: number; len: number }> = {};
  for (let i = 0; i < n; i += 1) {
    const o = 12 + i * 16;
    out[buf.toString('latin1', o, o + 4)] = { off: buf.readUInt32BE(o + 8), len: buf.readUInt32BE(o + 12) };
  }
  return out;
}

function nameRecord(buf: Buffer, nameId: number): string | undefined {
  const nm = tables(buf).name;
  if (!nm) return undefined;
  const count = buf.readUInt16BE(nm.off + 2);
  const strings = buf.readUInt16BE(nm.off + 4);
  for (let i = 0; i < count; i += 1) {
    const r = nm.off + 6 + i * 12;
    if (buf.readUInt16BE(r) === 3 && buf.readUInt16BE(r + 6) === nameId) {
      const len = buf.readUInt16BE(r + 8);
      const off = buf.readUInt16BE(r + 10);
      return Buffer.from(buf.subarray(nm.off + strings + off, nm.off + strings + off + len)).swap16().toString('utf16le');
    }
  }
  return undefined;
}

describe('Instrument Sans font files (PR-02)', () => {
  it.each(EXPECTED)('$file is the approved static font, byte for byte', ({ file, bytes, sha256, postScript, weight }) => {
    const buf = fs.readFileSync(path.join(DIR, file));
    expect(buf.length).toBe(bytes);
    expect(crypto.createHash('sha256').update(buf).digest('hex')).toBe(sha256);
    expect([0x00010000, 0x74727565]).toContain(buf.readUInt32BE(0)); // TrueType outlines
    const t = tables(buf);
    expect(t.fvar).toBeUndefined(); // variable fonts are not supported by Android RN
    expect(nameRecord(buf, 1)).toBe('Instrument Sans');
    expect(nameRecord(buf, 6)).toBe(postScript);
    const os2 = t['OS/2'];
    expect(os2).toBeDefined();
    expect(buf.readUInt16BE((os2?.off ?? 0) + 4)).toBe(weight);
  });

  it('ships the OFL 1.1 text with the copyright line', () => {
    const ofl = fs.readFileSync(path.join(DIR, 'OFL.txt'), 'utf8');
    expect(ofl).toContain('Copyright 2022 The Instrument Sans Project Authors');
    expect(ofl).toContain('SIL OPEN FONT LICENSE Version 1.1');
  });

  it('adds only the two fonts (size budget < 140 KB) plus licence and provenance', () => {
    const files = fs.readdirSync(DIR).sort();
    expect(files).toEqual(['InstrumentSans-Bold.ttf', 'InstrumentSans-Regular.ttf', 'OFL.txt', 'README.md']);
    const total = files.reduce((sum, f) => sum + fs.statSync(path.join(DIR, f)).size, 0);
    expect(total).toBeLessThan(140 * 1024);
  });
});
