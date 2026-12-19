function fileKind(data) {
    // What a file is, from its first bytes: 'zip' (a proof bundle or an .asics envelope), 'pdf',
    // 'token' (a time-stamp proof: an RFC 3161 response, .tsr, or a token alone, .tst), or 'other'.
    // Only the first bytes are read: Obsignus reads the rest.
    const bytes = Buffer.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : null;
    if (!bytes || bytes.length < 4) return 'other';
    if (bytes.readUInt32LE(0) === 0x04034b50) return 'zip';
    // The header of a PDF may come after up to 1,024 bytes (ISO 32000, 7.5.2).
    if (bytes.subarray(0, 1024).includes('%PDF-')) return 'pdf';
    // The start and the length of the content of the DER element at i; null when cut short.
    const header = (i) => {
        if (i + 2 > bytes.length) return null;
        let length = bytes[i + 1];
        let start = i + 2;
        if (length === 0x80) return [start, null];
        if (length > 0x80) {
            const count = length & 0x7f;
            if (count > 4 || start + count > bytes.length) return null;
            length = 0;
            for (let k = 0; k < count; k++) length = length * 256 + bytes[start++];
        }
        return [start, length];
    };
    // The object identifier of a CMS SignedData, which a time-stamp token is.
    const signedData = (i) => bytes.subarray(i, i + 11).equals(Buffer.from('06092a864886f70d010702', 'hex'));
    if (bytes[0] !== 0x30) return 'other';
    const outer = header(0);
    if (!outer) return 'other';
    const i = outer[0];
    if (signedData(i)) return 'token';
    // A response: its status, then the token.
    if (bytes[i] !== 0x30) return 'other';
    const status = header(i);
    if (!status || status[1] === null) return 'other';
    const j = status[0] + status[1];
    if (bytes[j] !== 0x30) return 'other';
    const token = header(j);
    return token !== null && signedData(token[0]) ? 'token' : 'other';
}
