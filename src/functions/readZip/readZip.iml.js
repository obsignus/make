function readZip(data, names) {
    // The entries of a ZIP archive, from its central directory: [{ name, data }]. With `names`,
    // only the entries of those names (without their folder) are read; the others come without
    // data. Null when the data is not a ZIP archive. Throws a sentence that says what is wrong
    // when the archive is damaged, encrypted, or not made as Obsignus makes it.
    const zip = Buffer.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : null;
    if (!zip || zip.length < 22 || zip.readUInt32LE(0) !== 0x04034b50) return null;
    const fail = (message) => {
        throw new Error(message);
    };
    // The end of the central directory is in the last 22 bytes, after a comment of up to 65,535.
    let end = -1;
    for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) {
        if (zip.readUInt32LE(i) === 0x06054b50) {
            end = i;
            break;
        }
    }
    if (end < 0) fail('The archive has no central directory.');
    const count = zip.readUInt16LE(end + 10);
    const offset = zip.readUInt32LE(end + 16);
    // A proof bundle has six entries, an envelope three: far fewer than this.
    if (count > 64) fail('The archive has too many entries.');
    if (offset + zip.readUInt32LE(end + 12) > end) fail('The central directory is out of the archive.');
    const base = (name) => name.replace(/\\/g, '/').split('/').pop();
    const list = [];
    for (let p = offset, n = 0; n < count; n++) {
        if (p + 46 > end || zip.readUInt32LE(p) !== 0x02014b50) fail('The central directory is damaged.');
        const flags = zip.readUInt16LE(p + 8);
        const nameLength = zip.readUInt16LE(p + 28);
        const nameBytes = zip.subarray(p + 46, p + 46 + nameLength);
        // The Finder of macOS writes UTF-8 names without the flag that says so.
        const utf8 = nameBytes.toString('utf8');
        const name = flags & 0x800 || !utf8.includes('\ufffd') ? utf8 : nameBytes.toString('latin1');
        const entry = {
            name,
            encrypted: (flags & 1) === 1,
            method: zip.readUInt16LE(p + 10),
            packed: zip.readUInt32LE(p + 20),
            size: zip.readUInt32LE(p + 24),
            local: zip.readUInt32LE(p + 42),
        };
        p += 46 + nameLength + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
        // Folders and the files macOS adds are not part of what Obsignus made.
        if (name.endsWith('/') || name.startsWith('__MACOSX/') || base(name) === '.DS_Store') continue;
        list.push(entry);
    }
    return list.map((entry) => {
        if (names && !names.includes(base(entry.name))) return { name: entry.name };
        if (entry.encrypted) fail(`${entry.name} is encrypted.`);
        // A time-stamped PDF of 25 MB, with its validation data, fits in this.
        if (entry.size > 64 * 1024 * 1024) fail(`${entry.name} is too large.`);
        const p = entry.local;
        if (p + 30 > zip.length || zip.readUInt32LE(p) !== 0x04034b50) fail(`${entry.name} is damaged.`);
        const start = p + 30 + zip.readUInt16LE(p + 26) + zip.readUInt16LE(p + 28);
        const packed = zip.subarray(start, start + entry.packed);
        if (packed.length !== entry.packed) fail(`${entry.name} is cut short.`);
        let content = null;
        if (entry.method === 0) content = packed;
        else if (entry.method === 8) content = iml.inflateRaw(packed, entry.size);
        else fail(`${entry.name} uses a compression method this module does not read.`);
        if (!content || content.length !== entry.size) fail(`${entry.name} is damaged.`);
        return { name: entry.name, data: content };
    });
}
