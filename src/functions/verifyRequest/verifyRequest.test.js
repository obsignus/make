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

it('checks a bundle that also holds its file as it is, with the hash of that file', () => {
    const plan = verifyRequest('minutes.zip', bundle('minutes.txt.tsr', TSR, { 'minutes.txt': DOCUMENT }));
    assert.ok(plan.body.signature.value.equals(TSR));
    assert.strictEqual(plan.body.signature.options.filename, 'minutes.txt.tsr');
    assert.strictEqual(plan.body.sha256, iml.sha256Hex(DOCUMENT));
    // The file itself is never sent.
    assert.deepStrictEqual(Object.keys(plan.body), ['signature', 'sha256']);
    assert.deepStrictEqual(plan.checked, { input: 'minutes.zip', kind: 'bundle', document: 'minutes.txt, in the bundle', sent: 'hash' });
});

it('sends the hash of a file changed in the bundle, which Obsignus tells from the proof', () => {
    const changed = Buffer.from('Minutes of the meeting, changed');
    const plan = verifyRequest('minutes.zip', bundle('minutes.txt.tsr', TSR, { 'minutes.txt': changed }));
    assert.strictEqual(plan.body.sha256, iml.sha256Hex(changed));
    assert.notStrictEqual(plan.body.sha256, iml.sha256Hex(DOCUMENT));
    assert.strictEqual(plan.checked.document, 'minutes.txt, in the bundle');
});

it('puts the Document field before the file in the bundle', () => {
    const both = bundle('minutes.txt.tsr', TSR, { 'minutes.txt': DOCUMENT });
    const other = Buffer.from('Another copy');
    const plan = verifyRequest('minutes.zip', both, 'minutes-v2.txt', other);
    assert.strictEqual(plan.body.sha256, iml.sha256Hex(other));
    assert.strictEqual(plan.checked.document, 'minutes-v2.txt');
    // A mapped file without data is asked for: the copy in the bundle never stands in for it.
    for (const mapped of [['minutes-v2.txt', Buffer.alloc(0)], ['minutes-v2.txt'], ['', 'text']]) {
        assert.throws(
            () => verifyRequest('minutes.zip', both, ...mapped),
            /^Error: The file mapped in the Document field has no data: map the file to check, or leave the field empty to check minutes\.txt in the bundle\.$/
        );
    }
    // Nothing is mapped.
    for (const empty of [['', Buffer.alloc(0)], ['', ''], [null, null]]) {
        assert.strictEqual(verifyRequest('minutes.zip', both, ...empty).checked.document, 'minutes.txt, in the bundle');
    }
});

it('refuses a bundle whose two files are not a file and its proof', () => {
    const refused = /^Error: minutes\.zip is a ZIP archive, but not an Obsignus proof bundle or an \.asics envelope\.$/;
    for (const kept of [{ 'invoice.txt': DOCUMENT }, { 'minutes.txt': DOCUMENT, 'notes.txt': 'x' }]) {
        assert.throws(() => verifyRequest('minutes.zip', bundle('minutes.txt.tsr', TSR, kept)), refused);
    }
});

it('asks for the file of the bundle when it cannot be read there', () => {
    const both = bundle('minutes.txt.tsr', TSR, { 'minutes.txt': DOCUMENT });
    // The file is the first entry: its method becomes one that is not read here (LZMA).
    both.writeUInt16LE(14, both.indexOf(Buffer.from('504b0102', 'hex')) + 10);
    assert.throws(
        () => verifyRequest('minutes.zip', both),
        /^Error: The file in this proof bundle cannot be read: minutes\.txt uses a compression method this module does not read\. Map minutes\.txt in the Document field\. Only its SHA-256 hash is sent\.$/
    );
    assert.strictEqual(verifyRequest('minutes.zip', both, 'minutes.txt', DOCUMENT).body.sha256, iml.sha256Hex(DOCUMENT));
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

it('asks for the file mapped without data, instead of checking the one in the envelope', () => {
    const alone = envelope('notes.txt', 'Notes');
    const inBundle = bundle('notes.txt.asics', alone);
    const asked = (place) => new RegExp(`^Error: The file mapped in the Document field has no data: map the file to check, or leave the field empty to check notes\\.txt in ${place}\\.$`);
    for (const mapped of [['notes-v2.txt', Buffer.alloc(0)], ['notes-v2.txt'], ['', 'text']]) {
        assert.throws(() => verifyRequest('notes.txt.asics', alone, ...mapped), asked('the envelope'));
        assert.throws(() => verifyRequest('obsignus-ts.zip', inBundle, ...mapped), asked('the envelope notes\\.txt\\.asics'));
    }
    // Nothing is mapped.
    for (const empty of [['', Buffer.alloc(0)], ['', ''], [null, null]]) {
        assert.strictEqual(verifyRequest('notes.txt.asics', alone, ...empty).checked.document, 'notes.txt, in the envelope');
        assert.strictEqual(verifyRequest('obsignus-ts.zip', inBundle, ...empty).checked.document, 'notes.txt, in the envelope notes.txt.asics');
    }
    // A time-stamped PDF is verified on its own, whatever is mapped, in a bundle too.
    for (const proof of [PDF, bundle('devis.pdf', PDF)]) {
        assert.strictEqual(verifyRequest('proof', proof, 'devis.pdf', Buffer.alloc(0)).checked.sent, 'file');
    }
    // Without a file in the bundle, the file is asked for by its name.
    assert.throws(() => verifyRequest('minutes.zip', bundle('minutes.txt.tsr', TSR), 'minutes.txt', Buffer.alloc(0)), /: map minutes\.txt in the Document field\./);
});

it('refuses what is not a proof', () => {
    assert.throws(() => verifyRequest('minutes.txt', DOCUMENT), /is not a proof bundle, a time-stamped PDF, an \.asics envelope or a \.tsr proof/);
    assert.throws(() => verifyRequest('archive.zip', zip({ 'a.txt': 'one' })), /is a ZIP archive, but not an Obsignus proof bundle/);
    assert.throws(() => verifyRequest('proof.zip', Buffer.alloc(0)), /The Proof field is empty/);
    assert.throws(() => verifyRequest('video.zip', Buffer.alloc(60 * 1024 * 1024)), /^Error: video\.zip weighs 60\.0 MB, more than a proof bundle, .* unzip it, then map its \.tsr proof in the Proof field and that file in the Document field\.$/);
    const cut = bundle('minutes.txt.tsr', TSR);
    assert.throws(() => verifyRequest('cut.zip', cut.subarray(0, cut.length - 30)), /^Error: cut\.zip cannot be opened: .* Map it as it was received\.$/);
});
