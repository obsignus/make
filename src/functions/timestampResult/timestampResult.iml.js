function timestampResult(headers, bundle, sent) {
    // The output of Time-stamp a file, besides the bundle itself: its file name, and what the
    // response headers and the journal of the bundle say of the time stamp and of the quota of the
    // API key. A bundle that cannot be read is still the proof: the headers tell the rest. `sent`
    // is what timestampRequest returned.
    const header = (name) => {
        const value = headers ? headers[name] : undefined;
        return value === undefined || value === null || value === '' ? undefined : String(value);
    };
    const count = (name) => (header(name) !== undefined && Number.isFinite(Number(header(name))) ? Number(header(name)) : undefined);
    let journal = {};
    let contents;
    try {
        const entries = iml.readZip(bundle, ['journal.json']);
        contents = Array.from(entries, (entry) => entry.name);
        const parsed = JSON.parse(entries.find((entry) => entry.data).data.toString('utf8'));
        if (parsed && typeof parsed === 'object') journal = parsed;
    } catch (error) {
        // Not readable here: the headers give the identifier, the level and the format.
    }
    const id = header('x-seal-id') || journal.seal_id || undefined;
    // The name the API gives the bundle, kept when it is a plain file name.
    const given = /filename="([^"/\\]+)"/.exec(header('content-disposition') || '');
    const fileName = given && /^[\w.-]+\.zip$/.test(given[1]) ? given[1] : /^[\w-]+$/.test(id || '') ? `obsignus-${id}.zip` : 'obsignus-timestamp.zip';
    const stamped = (Array.isArray(journal.events) ? journal.events : []).find((event) => event && event.event === 'timestamped');
    const mode = header('x-obsignus-mode') || journal.mode || undefined;
    const format = header('x-seal-format') || journal.format || undefined;
    const notes = [];
    if (sent && sent.sent === 'file' && format === 'asics') {
        notes.push(
            `Obsignus could not put the time stamp inside this PDF (a PDF certified against any change, or one it cannot read): the bundle holds ${(sent.name || 'document.pdf') + '.asics'}, an envelope that keeps the PDF unchanged with its time-stamp token.`
        );
    }
    if (mode === 'test') notes.push('This is a test time stamp, made with a test API key: it has no value as proof.');
    return {
        fileName,
        timestamp_id: id,
        time: (stamped && stamped.at) || undefined,
        level: header('x-seal-level') || journal.level || undefined,
        format,
        test: mode === 'test',
        sent: sent ? sent.sent : undefined,
        document_name: sent ? sent.name : undefined,
        sha256: sent ? sent.sha256 : undefined,
        contents,
        mode,
        quota: {
            remaining: count('x-quota-remaining'),
            limit: count('x-quota-limit'),
            used: count('x-quota-used'),
            reset: header('x-quota-reset'),
        },
        note: notes.length ? notes.join(' ') : undefined,
    };
}
