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

it('tells a ZIP archive, a PDF and a time-stamp proof apart', () => {
    assert.strictEqual(fileKind(bundle('minutes.txt.tsr', TSR)), 'zip');
    assert.strictEqual(fileKind(PDF), 'pdf');
    assert.strictEqual(fileKind(Buffer.concat([Buffer.alloc(100, 32), PDF])), 'pdf');
    assert.strictEqual(fileKind(TOKEN), 'token');
    assert.strictEqual(fileKind(TSR), 'token');
});

it('calls anything else other', () => {
    assert.strictEqual(fileKind(Buffer.from('minutes of the meeting')), 'other');
    assert.strictEqual(fileKind(Buffer.concat([Buffer.alloc(1100, 32), PDF])), 'other');
    // A DER sequence that is not a CMS SignedData, and one cut short.
    assert.strictEqual(fileKind(Buffer.from('300d06092a864886f70d010701a000', 'hex')), 'other');
    assert.strictEqual(fileKind(TSR.subarray(0, 9)), 'other');
    assert.strictEqual(fileKind(Buffer.alloc(0)), 'other');
    assert.strictEqual(fileKind(undefined), 'other');
});
