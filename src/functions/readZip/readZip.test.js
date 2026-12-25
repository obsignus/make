// A ZIP archive of stored entries ({ name: content }), as readZip reads it: CRCs are not read.
const zip = (files) => {
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const [name, value] of Object.entries(files)) {
        const entry = Array.isArray(value) ? value : [0, Buffer.from(value), Buffer.from(value).length];
        const [method, data, size] = entry;
        const nameBytes = Buffer.from(name);
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(0x800, 6);
        local.writeUInt16LE(method, 8);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(size, 22);
        local.writeUInt16LE(nameBytes.length, 26);
        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(0x800, 8);
        central.writeUInt16LE(method, 10);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(size, 24);
        central.writeUInt16LE(nameBytes.length, 28);
        central.writeUInt32LE(offset, 42);
        locals.push(local, nameBytes, data);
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
    return Buffer.concat([...locals, directory, end]);
};
// "Hello, Hello, Hello!" deflated with a fixed Huffman code.
const DEFLATED = [8, Buffer.from('80jNycnXUfBAohQB', 'base64'), 20];

it('reads stored and deflated entries, and skips folders and macOS files', () => {
    const archive = zip({ 'a.txt': 'stored', 'folder/': '', 'folder/b.txt': DEFLATED, '__MACOSX/._a.txt': 'x', '.DS_Store': 'x' });
    const entries = readZip(archive);
    assert.deepStrictEqual(entries.map((entry) => entry.name), ['a.txt', 'folder/b.txt']);
    assert.strictEqual(entries[0].data.toString(), 'stored');
    assert.strictEqual(entries[1].data.toString(), 'Hello, Hello, Hello!');
});

it('reads only the entries named, by their name without folder', () => {
    const entries = readZip(zip({ 'a.txt': 'one', 'folder/b.txt': 'two' }), ['b.txt']);
    assert.strictEqual(entries[0].data, undefined);
    assert.strictEqual(entries[1].data.toString(), 'two');
    assert.deepStrictEqual(readZip(zip({ 'a.txt': 'one' }), []), [{ name: 'a.txt' }]);
});

it('reads UTF-8 names that the archive does not declare, as the Finder of macOS writes them', () => {
    // The flags of the only entry, in the central directory.
    const undeclared = (archive) => {
        archive.writeUInt16LE(0, archive.indexOf(Buffer.from('504b0102', 'hex')) + 8);
        return archive;
    };
    assert.strictEqual(readZip(undeclared(zip({ 'e\u0301te\u0301.pdf': 'x' })))[0].name, 'e\u0301te\u0301.pdf');
    // Not UTF-8: one byte, one character.
    const latin1 = undeclared(zip({ 'ete.pdf': 'x' }));
    latin1[latin1.lastIndexOf('ete.pdf')] = 0xe9;
    assert.strictEqual(readZip(latin1)[0].name, '\u00e9te.pdf');
});

it('returns null for what is not a ZIP archive, and refuses a damaged one', () => {
    assert.strictEqual(readZip(Buffer.from('%PDF-1.7')), null);
    assert.strictEqual(readZip('text'), null);
    const archive = zip({ 'a.txt': 'one' });
    assert.throws(() => readZip(archive.subarray(0, archive.length - 22)), /no central directory/);
    const cut = zip({ 'b.txt': [8, DEFLATED[1].subarray(0, 4), 20] });
    assert.throws(() => readZip(cut), /b\.txt is damaged/);
    const other = zip({ 'c.txt': [12, Buffer.from('x'), 1] });
    assert.throws(() => readZip(other), /c\.txt uses a compression method/);
});
