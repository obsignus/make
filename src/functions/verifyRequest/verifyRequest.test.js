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

const DOCUMENT = Buffer.from('Minutes of the meeting');

it('sends a time-stamped PDF itself', () => {
    const plan = verifyRequest('devis-timestamped.pdf', PDF);
    assert.ok(plan.body.file.value.equals(PDF));
    assert.strictEqual(plan.body.file.options.filename, 'devis-timestamped.pdf');
    assert.deepStrictEqual(plan.checked, { document: 'devis-timestamped.pdf', input: 'devis-timestamped.pdf', kind: 'pdf', sent: 'file', note: undefined });
    assert.match(verifyRequest('devis.pdf', PDF, 'devis.pdf', DOCUMENT).checked.note, /the Document field was not used/);
});

it('sends a .tsr proof with the hash of the document, never the document', () => {
    const plan = verifyRequest('minutes.txt.tsr', TSR, 'minutes.txt', DOCUMENT);
    assert.ok(plan.body.signature.value.equals(TSR));
    assert.strictEqual(plan.body.sha256, iml.sha256Hex(DOCUMENT));
    assert.strictEqual(plan.body.file, undefined);
    assert.deepStrictEqual(plan.checked, { input: 'minutes.txt.tsr', kind: 'token', document: 'minutes.txt', sent: 'hash' });
    assert.throws(() => verifyRequest('minutes.txt.tsr', TSR), /is a time-stamp proof: map the file it time-stamps in the Document field/);
});

it('reads a proof bundle as it is: a hash, a PDF or an envelope', () => {
    const ofHash = verifyRequest('obsignus-ts.zip', bundle('minutes.txt.tsr', TSR), 'minutes.txt', DOCUMENT);
    assert.strictEqual(ofHash.body.sha256, iml.sha256Hex(DOCUMENT));
    assert.strictEqual(ofHash.checked.kind, 'bundle');
    assert.throws(() => verifyRequest('obsignus-ts.zip', bundle('minutes.txt.tsr', TSR)), /^Error: This proof bundle time-stamps minutes\.txt by its hash: map minutes\.txt in the Document field/);
    const ofPdf = verifyRequest('obsignus-ts.zip', bundle('devis.pdf', PDF));
    assert.ok(ofPdf.body.file.value.equals(PDF));
    assert.strictEqual(ofPdf.checked.document, 'devis.pdf, in the bundle');
    const ofEnvelope = verifyRequest('obsignus-ts.zip', bundle('notes.txt.asics', envelope('notes.txt', 'Notes')));
    assert.ok(ofEnvelope.body.signature.value.equals(TSR));
    assert.strictEqual(ofEnvelope.body.sha256, iml.sha256Hex(Buffer.from('Notes')));
    assert.strictEqual(ofEnvelope.checked.document, 'notes.txt, in the envelope notes.txt.asics');
});

it('checks an .asics envelope with the file it holds, or the document mapped', () => {
    const plan = verifyRequest('notes.txt.asics', envelope('notes.txt', 'Notes'));
    assert.ok(plan.body.signature.value.equals(TOKEN));
    assert.strictEqual(plan.body.signature.options.filename, 'notes.txt.tst');
    assert.strictEqual(plan.body.sha256, iml.sha256Hex(Buffer.from('Notes')));
    assert.strictEqual(plan.checked.document, 'notes.txt, in the envelope');
    const changed = verifyRequest('notes.txt.asics', envelope('notes.txt', 'Notes'), 'notes-v2.txt', DOCUMENT);
    assert.strictEqual(changed.body.sha256, iml.sha256Hex(DOCUMENT));
    assert.strictEqual(changed.checked.document, 'notes-v2.txt');
});

it('refuses what is not a proof', () => {
    assert.throws(() => verifyRequest('minutes.txt', DOCUMENT), /is not a proof bundle, a time-stamped PDF, an \.asics envelope or a \.tsr proof/);
    assert.throws(() => verifyRequest('archive.zip', zip({ 'a.txt': 'one' })), /is a ZIP archive, but not an Obsignus proof bundle/);
    assert.throws(() => verifyRequest('proof.zip', Buffer.alloc(0)), /The Proof field is empty/);
    const cut = bundle('minutes.txt.tsr', TSR);
    assert.throws(() => verifyRequest('cut.zip', cut.subarray(0, cut.length - 30)), /^Error: cut\.zip cannot be opened: .* Map it as it was received\.$/);
});
