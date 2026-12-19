function inflateRaw(data, size) {
  // Raw DEFLATE decompression (RFC 1951) of a ZIP entry that must give exactly `size` bytes,
  // after puff.c, the reference decoder of zlib: Make's custom functions have no zlib. It stops
  // past `size`, so a crafted archive cannot fill memory. Null if damaged or of another size.
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  const fail = () => {
    throw new Error('damaged');
  };
  // A canonical Huffman code: how many codes of each length, then the symbols in code order.
  const code = (lengths, start, n) => {
    const counts = new Uint16Array(16);
    const offsets = new Uint16Array(16);
    const symbols = new Uint16Array(n);
    for (let i = 0; i < n; i++) counts[lengths[start + i]]++;
    counts[0] = 0;
    let left = 1;
    for (let l = 1; l < 16; l++) if ((left = left * 2 - counts[l]) < 0) fail();
    for (let l = 1; l < 15; l++) offsets[l + 1] = offsets[l] + counts[l];
    for (let i = 0; i < n; i++) if (lengths[start + i]) symbols[offsets[lengths[start + i]]++] = i;
    return { counts, symbols };
  };
  try {
    const input = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const out = Buffer.alloc(size);
    let at = 0, pos = 0, buf = 0, cnt = 0;
    const bits = (need) => {
      let v = buf;
      for (; cnt < need; cnt += 8) {
        if (pos >= input.length) fail();
        v |= input[pos++] << cnt;
      }
      buf = v >>> need;
      cnt -= need;
      return v & ((1 << need) - 1);
    };
    const decode = (c) => {
      let v = 0, first = 0, index = 0;
      for (let l = 1; l < 16; l++, v *= 2) {
        v |= bits(1);
        const n = c.counts[l];
        if (v - n < first) return c.symbols[index + v - first];
        index += n;
        first = (first + n) * 2;
      }
      return fail();
    };
    const block = (lit, dist) => {
      for (let s; (s = decode(lit)) !== 256; ) {
        if (s < 256) {
          if (at >= size) fail();
          out[at++] = s;
          continue;
        }
        if ((s -= 257) >= 29) fail();
        const len = LB[s] + bits(LE[s]);
        const d = decode(dist);
        if (d >= 30) fail();
        const back = DB[d] + bits(DE[d]);
        if (back > at || at + len > size) fail();
        // Byte by byte: the copy may overlap the bytes it writes.
        for (let i = 0; i < len; i++, at++) out[at] = out[at - back];
      }
    };
    const fixed = new Uint8Array(318).fill(8, 0, 144).fill(9, 144, 256).fill(7, 256, 280).fill(8, 280, 288).fill(5, 288);
    for (let last = 0; !last; ) {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        // A stored block starts on a byte boundary: the bits left are dropped.
        buf = cnt = 0;
        if (pos + 4 > input.length) fail();
        const len = input[pos] | (input[pos + 1] << 8);
        if (len !== (~(input[pos + 2] | (input[pos + 3] << 8)) & 0xffff)) fail();
        pos += 4;
        if (pos + len > input.length || at + len > size) fail();
        input.copy(out, at, pos, pos + len);
        pos += len;
        at += len;
      } else if (type === 1) {
        block(code(fixed, 0, 288), code(fixed, 288, 30));
      } else if (type === 2) {
        const nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4;
        if (nlen > 286 || ndist > 30) fail();
        const lengths = new Uint8Array(320);
        for (let i = 0; i < ncode; i++) lengths[ORDER[i]] = bits(3);
        const lencode = code(lengths, 0, 19);
        lengths.fill(0);
        for (let i = 0; i < nlen + ndist; ) {
          const s = decode(lencode);
          if (s < 16) {
            lengths[i++] = s;
            continue;
          }
          if (s === 16 && i === 0) fail();
          const value = s === 16 ? lengths[i - 1] : 0;
          let repeat = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
          if (i + repeat > nlen + ndist) fail();
          while (repeat--) lengths[i++] = value;
        }
        // A block without an end-of-block code could never end.
        if (!lengths[256]) fail();
        block(code(lengths, 0, nlen), code(lengths, nlen, ndist));
      } else fail();
    }
    return at === size ? out : null;
  } catch (error) {
    return null;
  }
}
