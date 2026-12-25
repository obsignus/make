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
    const proofs = 'a proof bundle, a time-stamped PDF, an .asics envelope or a .tsr proof';
    if (!proof || !proof.length) fail(`The Proof field is empty: map ${proofs}.`);
    const doc = bin(documentData);
    const hasDocument = Boolean(doc && doc.length);
    // What is mapped in Document goes before the file found with the proof, even without data.
    const mapped = documentName || (documentData || '').length;
    const max = 25 * 1024 * 1024;
    const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
    // A proof bundle weighs what its time-stamped PDF weighs, with its proof.
    if (proof.length > 2 * max + 1048576) {
        fail(`${name} weighs ${mb(proof.length)}, more than ${proofs} of Obsignus. If it is a proof bundle that also holds a large file, unzip it, then map its .tsr proof in the Proof field and that file in the Document field.`);
    }
    const sendPdf = (pdf, pdfName, checked) => {
        if (pdf.length > max) fail(`${pdfName} weighs ${mb(pdf.length)}, more than the 25 MB Obsignus verifies.`);
        const note = hasDocument ? `${pdfName} carries its time stamp inside it and is verified on its own: the Document field was not used.` : undefined;
        return { body: { file: { value: pdf, options: { filename: pdfName, contentType: 'application/pdf' } } }, checked: { document: pdfName, ...checked, sent: 'file', note } };
    };
    // The hash of the mapped document or, when nothing is mapped, of the `file` found in `place`.
    const sendHash = (token, tokenName, checked, file, place) => {
        if (mapped && !hasDocument) fail(`The file mapped in the Document field has no data: map the file to check, or leave the field empty to check ${file.name} in ${place}.`);
        return {
            body: {
                signature: { value: token, options: { filename: tokenName, contentType: 'application/octet-stream' } },
                sha256: iml.sha256Hex(hasDocument ? doc : file.data),
            },
            checked: { ...checked, document: hasDocument ? String(documentName || '').trim() || 'the document' : `${file.name}, in ${place}`, sent: 'hash' },
        };
    };
    const kind = iml.fileKind(proof);
    if (kind === 'pdf') return sendPdf(proof, input, { input, kind: 'pdf' });
    if (kind === 'token') {
        if (!hasDocument) fail(`${name} is a time-stamp proof: map the file it time-stamps in the Document field. Only the hash of that file is sent.`);
        return sendHash(proof, input, { input, kind: 'token' });
    }
    if (kind !== 'zip') {
        fail(`${name} is not ${proofs}. To check a file, map its proof in the Proof field and the file in the Document field.`);
    }
    let opened;
    try {
        opened = iml.openProof(proof, !hasDocument);
    } catch (error) {
        fail(`${name} cannot be opened: ${error.message} Map it as it was received.`);
    }
    if (opened && opened.envelope) {
        const { file, token } = opened.envelope;
        return sendHash(token, `${file.name}.tst`, { input, kind: 'envelope' }, file, 'the envelope');
    }
    if (!opened) fail(`${name} is a ZIP archive, but not an Obsignus proof bundle or an .asics envelope.`);
    const { object, token, kept, ask } = opened.bundle;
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
        return sendHash(token, `${file.name}.tsr`, checked, file, `the envelope ${object.name}`);
    }
    if (objectKind === 'token') {
        if (!hasDocument && !(kept && kept.data)) fail(ask);
        return sendHash(object.data, object.name, checked, kept, 'the bundle');
    }
    return fail(`${name} holds ${object.name}, which is not a time-stamp proof this module can check.`);
}
