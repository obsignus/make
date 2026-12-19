function verifyRequest(proofName, proofData, documentName, documentData) {
    // What Verify a time stamp sends for the Proof field, read as it is: a time-stamped PDF itself;
    // otherwise its time-stamp token with the SHA-256 hash of the file it covers, computed here, the
    // file never sent. Returns the multipart body and what was checked; throws a sentence otherwise.
    const bin = (x) => (Buffer.isBuffer(x) ? x : ArrayBuffer.isView(x) ? Buffer.from(x.buffer, x.byteOffset, x.byteLength) : null);
    const fail = (message) => {
        throw new Error(message);
    };
    const proof = bin(proofData);
    const input = String(proofName || '').trim() || 'proof';
    const name = String(proofName || '').trim() || 'The proof';
    if (!proof || !proof.length) fail('The Proof field is empty: map a proof bundle, a time-stamped PDF, an .asics envelope or a .tsr proof.');
    const doc = bin(documentData);
    const hasDocument = Boolean(doc && doc.length);
    const max = 25 * 1024 * 1024;
    const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
    // A proof bundle weighs what its time-stamped PDF weighs, with its proof.
    if (proof.length > 2 * max + 1048576) {
        fail(`${name} weighs more than ${mb(2 * max + 1048576)}: it is not a proof bundle, a time-stamped PDF, an .asics envelope or a .tsr proof of Obsignus.`);
    }
    const sendPdf = (pdf, pdfName, checked) => {
        if (pdf.length > max) fail(`${pdfName} weighs ${mb(pdf.length)}, more than the 25 MB Obsignus verifies.`);
        const note = hasDocument ? `${pdfName} carries its time stamp inside it and is verified on its own: the Document field was not used.` : undefined;
        return { body: { file: { value: pdf, options: { filename: pdfName, contentType: 'application/pdf' } } }, checked: { document: pdfName, ...checked, sent: 'file', note } };
    };
    // Without `file`, the hash of the mapped document, or of the file the envelope holds.
    const sendHash = (token, tokenName, checked, file) => ({
        body: {
            signature: { value: token, options: { filename: tokenName, contentType: 'application/octet-stream' } },
            sha256: iml.sha256Hex(file && !hasDocument ? file.data : doc),
        },
        checked: { ...checked, document: file && !hasDocument ? file.where : String(documentName || '').trim() || 'the document', sent: 'hash' },
    });
    const kind = iml.fileKind(proof);
    if (kind === 'pdf') return sendPdf(proof, input, { input, kind: 'pdf' });
    if (kind === 'token') {
        if (!hasDocument) fail(`${name} is a time-stamp proof: map the file it time-stamps in the Document field. Only the hash of that file is sent.`);
        return sendHash(proof, input, { input, kind: 'token' });
    }
    if (kind !== 'zip') {
        fail(`${name} is not a proof bundle, a time-stamped PDF, an .asics envelope or a .tsr proof. To check a file, map its proof in the Proof field and the file in the Document field.`);
    }
    let opened;
    try {
        opened = iml.openProof(proof);
    } catch (error) {
        fail(`${name} cannot be opened: ${error.message} Map it as it was received.`);
    }
    if (opened && opened.envelope) {
        const { file, token } = opened.envelope;
        return sendHash(token, `${file.name}.tst`, { input, kind: 'envelope' }, { data: file.data, where: `${file.name}, in the envelope` });
    }
    if (!opened) fail(`${name} is a ZIP archive, but not an Obsignus proof bundle or an .asics envelope.`);
    const { journal, object, token } = opened.bundle;
    const checked = { input, kind: 'bundle' };
    const objectKind = iml.fileKind(object.data);
    if (objectKind === 'pdf') return sendPdf(object.data, object.name, { ...checked, document: `${object.name}, in the bundle` });
    if (objectKind === 'zip') {
        let inner = null;
        try {
            inner = iml.openProof(object.data);
        } catch (error) {
            inner = null;
        }
        if (!inner || !inner.envelope) fail(`The envelope ${object.name} in ${name} cannot be read, or holds no time-stamp token.`);
        const file = inner.envelope.file;
        return sendHash(token, `${file.name}.tsr`, checked, { data: file.data, where: `${file.name}, in the envelope ${object.name}` });
    }
    if (objectKind === 'token') {
        if (!hasDocument) {
            const named = journal.document && typeof journal.document.name === 'string' && journal.document.name;
            const original = named ? named.replace(/\\/g, '/').split('/').pop() : object.name.replace(/\.tsr$/i, '');
            fail(`This proof bundle time-stamps ${original} by its hash: map ${original} in the Document field. Only its SHA-256 hash is sent.`);
        }
        return sendHash(object.data, object.name, checked);
    }
    return fail(`${name} holds ${object.name}, which is not a time-stamp proof this module can check.`);
}
