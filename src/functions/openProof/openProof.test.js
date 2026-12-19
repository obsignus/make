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

it('opens a proof bundle: its journal, its object and its token', () => {
    const opened = openProof(bundle('minutes.txt.tsr', TSR));
    assert.strictEqual(opened.bundle.journal.seal_id, 'ts_0123456789abcdef0123');
    assert.strictEqual(opened.bundle.object.name, 'minutes.txt.tsr');
    assert.ok(opened.bundle.object.data.equals(TSR));
    assert.ok(opened.bundle.token.equals(TSR));
});

it('opens an .asics envelope: the file it holds and its token', () => {
    const opened = openProof(envelope('notes.txt', 'Notes'));
    assert.strictEqual(opened.envelope.file.name, 'notes.txt');
    assert.strictEqual(opened.envelope.file.data.toString(), 'Notes');
    assert.ok(opened.envelope.token.equals(TOKEN));
});

it('returns null for another archive, and refuses a journal that cannot be read', () => {
    assert.strictEqual(openProof(zip({ 'a.txt': 'one', 'b.txt': 'two' })), null);
    assert.strictEqual(openProof(zip({ mimetype: 'application/zip', 'a.txt': 'one', 'META-INF/timestamp.tst': TOKEN })), null);
    assert.strictEqual(openProof(PDF), null);
    const broken = zip({ 'a.txt.tsr': TSR, 'timestamp.tsr': TSR, 'attestation.txt': 'A', 'journal.json': '{' });
    assert.throws(() => openProof(broken), /journal\.json cannot be read/);
});
