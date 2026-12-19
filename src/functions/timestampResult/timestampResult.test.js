// A ZIP archive of stored entries ({ name: content }), as Obsignus makes them; CRCs are not read.
const zip = (files) => {
    const parts = [];
    const centrals = [];
    let offset = 0;
    for (const [name, value] of Object.entries(files)) {
        const data = Buffer.from(value);
        const nameBytes = Buffer.from(name);
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(0x800, 6);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBytes.length, 26);
        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(0x800, 8);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBytes.length, 28);
        central.writeUInt32LE(offset, 42);
        parts.push(local, nameBytes, data);
        centrals.push(central, nameBytes);
        offset += 30 + nameBytes.length + data.length;
    }
    const directory = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(centrals.length / 2, 8);
    end.writeUInt16LE(centrals.length / 2, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...parts, directory, end]);
};
// A time-stamp token alone (.tst) and a time-stamp response (.tsr), as their first bytes read.
const TOKEN = Buffer.from("300d06092a864886f70d010702a000", "hex");
const TSR = Buffer.from("3014300302010030" + "0d06092a864886f70d010702a000", "hex");
const PDF = Buffer.from("%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");
// A proof bundle: the object time-stamped, the token, the attestation and the journal.
const bundle = (object, content, extra = {}) =>
    zip({
        [object]: content,
        "timestamp.tsr": TSR,
        "certificates.pem": "-----BEGIN CERTIFICATE-----\n",
        SHA256SUMS: "",
        "attestation.txt": "Attestation",
        "journal.json": JSON.stringify({ seal_id: "ts_0123456789abcdef0123", mode: "live", level: "RFC3161", format: "tsr", document: { name: "minutes.txt" }, events: [{ event: "timestamped", at: "2026-12-19T10:00:00Z" }], ...extra }),
    });
const envelope = (name, content) => zip({ mimetype: "application/vnd.etsi.asic-s+zip", [name]: content, "META-INF/timestamp.tst": TOKEN });

const HEADERS = {
    'content-disposition': 'attachment; filename="obsignus-ts_0123456789abcdef0123.zip"',
    'x-seal-id': 'ts_0123456789abcdef0123',
    'x-seal-level': 'RFC3161',
    'x-seal-format': 'tsr',
    'x-obsignus-mode': 'live',
    'x-quota-remaining': '41',
    'x-quota-limit': '42',
    'x-quota-used': '1',
    'x-quota-reset': '2027-12-18T10:00:00Z',
};

it('describes the bundle from the headers and its journal', () => {
    const result = timestampResult(HEADERS, bundle('minutes.txt.tsr', TSR), { sent: 'hash', sha256: 'ab'.repeat(32), name: 'minutes.txt' });
    assert.strictEqual(result.fileName, 'obsignus-ts_0123456789abcdef0123.zip');
    assert.strictEqual(result.timestamp_id, 'ts_0123456789abcdef0123');
    assert.strictEqual(result.time, '2026-12-19T10:00:00Z');
    assert.strictEqual(result.level, 'RFC3161');
    assert.strictEqual(result.test, false);
    assert.strictEqual(result.sent, 'hash');
    assert.strictEqual(result.document_name, 'minutes.txt');
    assert.deepStrictEqual(result.contents, ['minutes.txt.tsr', 'timestamp.tsr', 'certificates.pem', 'SHA256SUMS', 'attestation.txt', 'journal.json']);
    assert.deepStrictEqual(result.quota, { remaining: 41, limit: 42, used: 1, reset: '2027-12-18T10:00:00Z' });
    assert.strictEqual(result.note, undefined);
});

it('notes a test time stamp, and a PDF that came back in an envelope', () => {
    const headers = { ...HEADERS, 'x-obsignus-mode': 'test', 'x-seal-format': 'asics' };
    const result = timestampResult(headers, bundle('devis.pdf.asics', 'x'), { sent: 'file', sha256: 'ab'.repeat(32), name: 'devis.pdf' });
    assert.strictEqual(result.test, true);
    assert.match(result.note, /^Obsignus could not put the time stamp inside this PDF .* devis\.pdf\.asics, .* This is a test time stamp/);
});

it('keeps the headers when the bundle cannot be read', () => {
    const result = timestampResult({ 'x-seal-id': 'ts_abc', 'content-disposition': 'attachment; filename="../x.zip"' }, Buffer.from('not a zip'), undefined);
    assert.strictEqual(result.fileName, 'obsignus-ts_abc.zip');
    assert.strictEqual(result.contents, undefined);
    assert.strictEqual(result.time, undefined);
    assert.deepStrictEqual(result.quota, { remaining: undefined, limit: undefined, used: undefined, reset: undefined });
});
