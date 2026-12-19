function timestampRequest(fileName, data, timestampedPdf, language) {
    // What Time-stamp a file sends to Obsignus. By default the SHA-256 hash of the file, computed
    // here, with its name: the file itself never leaves Make. With Time-stamped PDF, the PDF itself,
    // of up to 25 MB, checked first. Returns the multipart body, and what the output says of the
    // file. Throws a sentence, sent nowhere, when the file cannot be time-stamped as asked.
    const bytes = Buffer.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : null;
    const name = String(fileName === undefined || fileName === null ? '' : fileName).trim();
    const nothing = 'Nothing was sent to Obsignus.';
    if (!bytes) throw new Error(`The Data field does not hold a file: map the Data of a file from an earlier module. ${nothing}`);
    if (!bytes.length) throw new Error(`${name || 'The file'} is empty: there is nothing to time-stamp. ${nothing}`);
    const pdf = timestampedPdf === true || /^(true|yes|on|1)$/i.test(String(timestampedPdf === undefined || timestampedPdf === null ? '' : timestampedPdf).trim());
    const lang = String(language === undefined || language === null ? '' : language).trim().toLowerCase();
    const body = {};
    if (pdf) {
        const instead = `Time-stamp it by its hash instead, with Time-stamped PDF set to No. ${nothing}`;
        if (bytes.length > 25 * 1024 * 1024) {
            throw new Error(
                `${name || 'The file'} weighs more than the 25 MB Obsignus accepts for a PDF to time-stamp inside. Time-stamp it by its hash instead, with Time-stamped PDF set to No: a hash has no size limit. ${nothing}`
            );
        }
        // The header of a PDF may come after up to 1,024 bytes (ISO 32000, 7.5.2).
        if (!bytes.subarray(0, 1024).includes('%PDF-')) {
            throw new Error(`${name || 'The file'} is not a PDF: only a PDF comes back with the time stamp inside it. ${instead}`);
        }
        // An encrypted PDF names its encryption dictionary in its trailer, or in the dictionary of
        // its cross-reference stream: neither is compressed.
        if (/\/Encrypt\s*(?:\d+\s+\d+\s+R|<<)/.test(bytes.toString('latin1'))) {
            throw new Error(`${name || 'The PDF'} is protected with a password, so Obsignus cannot put the time stamp inside it. ${instead}`);
        }
        body.file = { value: bytes, options: { filename: name || 'document.pdf', contentType: 'application/pdf' } };
    }
    const sha256 = iml.sha256Hex(bytes);
    if (!pdf) {
        body.sha256 = sha256;
        // Without a name, the bundle calls the file "document".
        if (name) body.filename = name;
    }
    // An empty language is refused by Obsignus: without one, the attestation follows the account.
    if (lang) body.lang = lang;
    return { body, sent: pdf ? 'file' : 'hash', sha256, name: name || undefined };
}
