const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const TEXT = Buffer.from('Minutes of the meeting');
const TEXT_HASH = iml.sha256Hex(TEXT);

it('sends the hash and the name of the file by default, never the file', () => {
    const request = timestampRequest('minutes.txt', TEXT, false, undefined);
    assert.deepStrictEqual(request.body, { sha256: TEXT_HASH, filename: 'minutes.txt' });
    assert.strictEqual(request.sent, 'hash');
    assert.strictEqual(request.sha256, TEXT_HASH);
    assert.strictEqual(request.name, 'minutes.txt');
});

it('sends the language only when one is chosen', () => {
    assert.strictEqual(timestampRequest('minutes.txt', TEXT, false, 'FR ').body.lang, 'fr');
    assert.ok(!('lang' in timestampRequest('minutes.txt', TEXT, false, '').body));
    assert.ok(!('filename' in timestampRequest('', TEXT, false).body));
});

it('sends the PDF itself when asked, with its name', () => {
    const request = timestampRequest('devis.pdf', PDF, true, 'en');
    assert.ok(request.body.file.value.equals(PDF));
    assert.deepStrictEqual(request.body.file.options, { filename: 'devis.pdf', contentType: 'application/pdf' });
    assert.strictEqual(request.body.sha256, undefined);
    assert.strictEqual(request.body.lang, 'en');
    assert.strictEqual(request.sent, 'file');
    assert.strictEqual(timestampRequest('devis.pdf', PDF, 'true').sent, 'file');
});

it('refuses before sending what cannot be time-stamped as asked', () => {
    assert.throws(() => timestampRequest('empty.txt', Buffer.alloc(0), false), /^Error: empty\.txt is empty: there is nothing to time-stamp\. Nothing was sent to Obsignus\.$/);
    assert.throws(() => timestampRequest('minutes.txt', TEXT, true), /minutes\.txt is not a PDF: .* Time-stamped PDF set to No\. Nothing was sent/);
    const locked = Buffer.concat([PDF, Buffer.from('trailer << /Encrypt 5 0 R >>')]);
    assert.throws(() => timestampRequest('locked.pdf', locked, true), /locked\.pdf is protected with a password/);
    assert.throws(() => timestampRequest('big.pdf', Buffer.alloc(25 * 1024 * 1024 + 1, 32), true), /weighs more than the 25 MB/);
    assert.throws(() => timestampRequest('minutes.txt', 'some text', false), /does not hold a file/);
});
