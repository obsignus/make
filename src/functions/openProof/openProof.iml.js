function openProof(data, withFile) {
    // A ZIP archive opened as Obsignus makes them, without unzipping it anywhere: a proof bundle
    // gives { bundle: { journal, original, object, token, kept, ask } }, with the name of the
    // original file and the object time-stamped (the .tsr proof of a hash, the time-stamped PDF or
    // the .asics envelope); an ASiC-S envelope with a time-stamp token gives
    // { envelope: { file, token } }. Null for another archive. Throws a sentence when the archive
    // cannot be read. Only the entries it needs are decompressed. With `withFile`, `kept` is the
    // original file when it is in the bundle, next to its proof: { name, data }, or { name, error }
    // when it cannot be read. `ask` is the sentence that asks for the original file of a hash.
    const listed = iml.readZip(data, []);
    if (!listed) return null;
    const base = (name) => name.replace(/\\/g, '/').split('/').pop();
    // The files every proof bundle holds, besides the object time-stamped.
    const known = ['timestamp.tsr', 'certificates.pem', 'SHA256SUMS', 'attestation.txt', 'journal.json'];
    const names = listed.map((entry) => base(entry.name));
    const objects = names.filter((name) => !known.includes(name));
    // The name of a file as Obsignus writes it on its proof: accents composed, no invisible
    // character, blanks closed up, and cut to 120 characters with its extension kept.
    const plain = (name) => {
        // Not a literal: one that Make could not parse would stop every scenario of the app.
        const invisible = new RegExp('\\p{C}', 'gu');
        const clean = name.normalize('NFC').replace(invisible, '').replace(/\s+/g, ' ').trim();
        if (clean.length <= 120) return clean;
        const [, stem, extension = ''] = /^(.+?)(\.[^.]{0,16})?$/.exec(clean);
        return stem.slice(0, 120 - extension.length).trim() + extension;
    };
    // Of two objects, `<name>.tsr` and `<name>` are a proof and the file kept with it.
    const isPair = ([proof, file]) => proof.endsWith('.tsr') && plain(proof.slice(0, -4)) === plain(file);
    const pair = objects.length === 2 ? [objects, [objects[1], objects[0]]].find(isPair) : undefined;
    const [object, file] = pair || objects;
    if (['timestamp.tsr', 'journal.json', 'attestation.txt'].every((name) => names.includes(name)) && (pair || objects.length === 1)) {
        const read = iml.readZip(data, ['timestamp.tsr', 'journal.json', object]);
        const entry = (name) => read.find((item) => item.data && base(item.name) === name);
        let journal = null;
        try {
            journal = JSON.parse(entry('journal.json').data.toString('utf8'));
        } catch (error) {
            journal = null;
        }
        if (!journal || typeof journal !== 'object') throw new Error('journal.json cannot be read.');
        const named = journal.document && typeof journal.document.name === 'string' && base(journal.document.name);
        let kept;
        if (pair && withFile) {
            try {
                kept = { name: file, data: iml.readZip(data, [file]).find((item) => item.data).data };
            } catch (error) {
                kept = { name: file, error: error.message };
            }
        }
        const original = named || object.replace(/\.tsr$/i, '');
        const why = kept && kept.error ? `The file in this proof bundle cannot be read: ${kept.error} Map` : `This proof bundle time-stamps ${original} by its hash: map`;
        return {
            bundle: {
                journal,
                original,
                object: { name: object, data: entry(object).data },
                token: entry('timestamp.tsr').data,
                kept,
                ask: `${why} ${original} in the Document field. Only its SHA-256 hash is sent.`,
            },
        };
    }
    const files = listed.filter((entry) => entry.name !== 'mimetype' && !entry.name.startsWith('META-INF/'));
    if (!listed.some((entry) => entry.name === 'mimetype') || !listed.some((entry) => entry.name === 'META-INF/timestamp.tst') || files.length !== 1) {
        return null;
    }
    const read = iml.readZip(data, ['mimetype', 'timestamp.tst', base(files[0].name)]);
    const entry = (name) => read.find((item) => item.data && item.name === name);
    if (entry('mimetype').data.toString('latin1').trim() !== 'application/vnd.etsi.asic-s+zip') return null;
    return { envelope: { file: { name: base(files[0].name), data: entry(files[0].name).data }, token: entry('META-INF/timestamp.tst').data } };
}
