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
// A proof bundle: the object time-stamped, the token, the attestation and the journal; `kept`
// adds files to it, as a person who keeps their file with its proof does.
const bundle = (object, content, kept = {}) =>
    zip({
        ...kept,
        [object]: content,
        "timestamp.tsr": TSR,
        "certificates.pem": "-----BEGIN CERTIFICATE-----\n",
        SHA256SUMS: "",
        "attestation.txt": "Attestation",
        "journal.json": JSON.stringify({ seal_id: "ts_0123456789abcdef0123", mode: "live", level: "RFC3161", format: "tsr", document: { name: "minutes.txt" }, events: [{ event: "timestamped", at: "2026-12-19T10:00:00Z" }] }),
    });
const envelope = (name, content) => zip({ mimetype: "application/vnd.etsi.asic-s+zip", [name]: content, "META-INF/timestamp.tst": TOKEN });

it('opens a proof bundle: its journal, its object and its token', () => {
    const opened = openProof(bundle('minutes.txt.tsr', TSR));
    assert.strictEqual(opened.bundle.journal.seal_id, 'ts_0123456789abcdef0123');
    assert.strictEqual(opened.bundle.original, 'minutes.txt');
    assert.strictEqual(opened.bundle.object.name, 'minutes.txt.tsr');
    assert.ok(opened.bundle.object.data.equals(TSR));
    assert.ok(opened.bundle.token.equals(TSR));
});

it('opens a bundle that also holds the file its proof time-stamps, read only when asked for', () => {
    const both = bundle('devis.pdf.tsr', TSR, { 'devis.pdf': PDF });
    const { object, kept } = openProof(both, true).bundle;
    assert.strictEqual(object.name, 'devis.pdf.tsr');
    assert.ok(object.data.equals(TSR));
    assert.strictEqual(kept.name, 'devis.pdf');
    assert.ok(kept.data.equals(PDF));
    assert.strictEqual(openProof(both).bundle.object.name, 'devis.pdf.tsr');
    assert.strictEqual(openProof(both).bundle.kept, undefined);
    assert.strictEqual(openProof(bundle('devis.pdf.tsr', TSR), true).bundle.kept, undefined);
    // In a folder, the proof first; without a name in the journal, the proof gives it.
    const files = { 'devis.pdf.tsr': TSR, 'devis.pdf': PDF, 'timestamp.tsr': TSR, 'attestation.txt': 'A', 'journal.json': '{}' };
    const again = openProof(zip(Object.fromEntries(Object.entries(files).map(([name, data]) => [`site/${name}`, data]))), true).bundle;
    assert.strictEqual(again.object.name, 'devis.pdf.tsr');
    assert.strictEqual(again.original, 'devis.pdf');
    assert.ok(again.kept.data.equals(PDF));
});

it('says why the file kept in a bundle cannot be read', () => {
    const both = bundle('devis.pdf.tsr', TSR, { 'devis.pdf': PDF });
    // The file is the first entry: encrypted.
    both.writeUInt16LE(0x801, both.indexOf(Buffer.from('504b0102', 'hex')) + 8);
    const { object, kept } = openProof(both, true).bundle;
    assert.ok(object.data.equals(TSR));
    assert.strictEqual(kept.data, undefined);
    assert.strictEqual(kept.error, 'devis.pdf is encrypted.');
});

it('knows a file by the name Obsignus gives it: accents composed, blanks closed up, 120 characters', () => {
    const names = {
        'devis  e\u0301te\u0301\u200b.pdf': 'devis \u00e9t\u00e9.pdf.tsr',
        [`${'a'.repeat(130)}.pdf`]: `${'a'.repeat(116)}.pdf.tsr`,
        [`${'a'.repeat(115)} ${'b'.repeat(20)}.pdf`]: `${'a'.repeat(115)}.pdf.tsr`,
        ['c'.repeat(130)]: `${'c'.repeat(120)}.tsr`,
    };
    for (const [name, proof] of Object.entries(names)) {
        assert.strictEqual(openProof(bundle(proof, TSR, { [name]: PDF }), true).bundle.kept.name, name);
    }
});

it('returns null for a bundle whose other files are not a file and its proof', () => {
    assert.strictEqual(openProof(bundle('devis.pdf.tsr', TSR, { 'facture.pdf': PDF })), null);
    assert.strictEqual(openProof(bundle('devis-timestamped.pdf', PDF, { 'devis.pdf': PDF })), null);
    assert.strictEqual(openProof(bundle('devis.pdf.tsr', TSR, { 'devis.pdf': PDF, 'notes.txt': 'x' })), null);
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
