function errorMessage(code, body, statusCode) {
    // The message for an error answer of Obsignus: its code (the `error` field), its body and its
    // HTTP status. The error handling of the Base and of the connection call it for every error.
    const pricing = body && typeof body.pricing_url === 'string' && /^https:\/\/obsignus\.com\//.test(body.pricing_url) ? body.pricing_url : 'https://obsignus.com/pricing/';
    const again = 'Nothing was counted: run the scenario again in a few minutes.';
    const messages = {
        missing_api_key: 'The request has no Obsignus API key.',
        invalid_api_key: 'The Obsignus API key is invalid or has been revoked. Create a key in the API tab of your Obsignus dashboard (https://obsignus.com/dashboard/) and update the connection.',
        rate_limited: 'Obsignus accepts 10 requests per second per API key.',
        no_seals_left: `The Obsignus account of this API key has no time stamp left. Buy a pack to continue: ${pricing}`,
        trial_exhausted: `The free time stamps of this Obsignus account are used up. Buy a pack to continue: ${pricing}`,
        trial_expired: `The free time stamps of this Obsignus account have expired. Buy a pack to continue: ${pricing}`,
        file_missing: 'Obsignus received neither a file nor a hash.',
        file_empty: 'The file is empty: there is nothing to time-stamp.',
        file_too_large: 'The file is larger than the 25 MB Obsignus accepts.',
        file_and_digest: 'Obsignus received both a file and a hash.',
        invalid_digest: 'Obsignus refused the SHA-256 hash of the file.',
        invalid_lang: 'The attestation language must be English (en) or French (fr).',
        pdf_unreadable: 'Obsignus cannot read this PDF: it may be damaged or incomplete.',
        pdf_encrypted: 'This PDF is protected with a password: the time stamps inside it cannot be read. Verify its .asics envelope instead, or the PDF with its .tsr proof.',
        signature_missing: 'Map the time-stamp proof in the Proof field.',
        signature_unreadable: 'The time-stamp proof cannot be read: map the .tsr file as it was received.',
        unsupported_digest_algorithm: 'This proof covers a hash other than SHA-256: it cannot be checked with the hash of the file.',
        container_unreadable: 'This file does not open as an .asics envelope: map the envelope as it was received.',
        container_too_large: 'The file in this envelope is larger than the 25 MB Obsignus verifies.',
        timestamp_unavailable: `The time-stamping service is temporarily unavailable. ${again}`,
        service_unavailable: `Obsignus is temporarily unavailable. ${again}`,
        internal_error: 'Obsignus had an internal error. Nothing was counted: run the scenario again, and if it happens again, write to contact@obsignus.com.',
        not_found: 'This Obsignus module is not available. Try again later.',
    };
    if (code === 'test_daily_limit') {
        const limit = body && Number.isInteger(body.limit) ? ` (${body.limit} a day)` : '';
        const reset = body && typeof body.reset_at === 'string' ? ` (${body.reset_at})` : '';
        return `This test key has made all its test time stamps for today${limit}. It can time-stamp again after midnight UTC${reset}.`;
    }
    // A table entry for a code from the API, never a property every object inherits.
    if (typeof code === 'string' && Object.prototype.hasOwnProperty.call(messages, code)) return messages[code];
    if (Number(statusCode) >= 500) return `Obsignus is temporarily unavailable. ${again}`;
    const said = body && typeof body.message === 'string' && body.message.trim() ? ` ${body.message.trim().slice(0, 300)}` : '';
    return `Obsignus refused the request.${said}`;
}
