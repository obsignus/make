function openProof(data) {
    // A ZIP archive opened as Obsignus makes them, without unzipping it anywhere: a proof bundle
    // gives { bundle: { journal, object, token } }, with the object it time-stamps (the .tsr proof
    // of a hash, the time-stamped PDF or the .asics envelope); an ASiC-S envelope with a time-stamp
    // token gives { envelope: { file, token } }. Null for another archive. Throws a sentence when
    // the archive cannot be read. Only the entries it needs are decompressed.
    const listed = iml.readZip(data, []);
    if (!listed) return null;
    const base = (name) => name.replace(/\\/g, '/').split('/').pop();
    // The files every proof bundle holds, besides the object time-stamped.
    const known = ['timestamp.tsr', 'certificates.pem', 'SHA256SUMS', 'attestation.txt', 'journal.json'];
    const names = listed.map((entry) => base(entry.name));
    const objects = listed.filter((entry) => !known.includes(base(entry.name)));
    if (['timestamp.tsr', 'journal.json', 'attestation.txt'].every((name) => names.includes(name)) && objects.length === 1) {
        const object = base(objects[0].name);
        const read = iml.readZip(data, ['timestamp.tsr', 'journal.json', object]);
        const entry = (name) => read.find((item) => item.data && base(item.name) === name);
        let journal = null;
        try {
            journal = JSON.parse(entry('journal.json').data.toString('utf8'));
        } catch (error) {
            journal = null;
        }
        if (!journal || typeof journal !== 'object') throw new Error('journal.json cannot be read.');
        return { bundle: { journal, object: { name: object, data: entry(object).data }, token: entry('timestamp.tsr').data } };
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
