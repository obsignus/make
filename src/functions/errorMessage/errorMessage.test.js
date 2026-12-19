it('words the codes about the key, the balance and the file', () => {
    assert.match(errorMessage('invalid_api_key'), /invalid or has been revoked.*https:\/\/obsignus\.com\/dashboard\//);
    assert.match(errorMessage('no_seals_left', {}), /no time stamp left\. Buy a pack to continue: https:\/\/obsignus\.com\/pricing\/$/);
    assert.match(errorMessage('trial_exhausted', { pricing_url: 'https://obsignus.com/fr/tarifs/' }), /continue: https:\/\/obsignus\.com\/fr\/tarifs\/$/);
    // A pricing address that is not one of Obsignus is never shown.
    assert.match(errorMessage('trial_expired', { pricing_url: 'https://example.com/' }), /continue: https:\/\/obsignus\.com\/pricing\/$/);
    assert.strictEqual(errorMessage('invalid_lang'), 'The attestation language must be English (en) or French (fr).');
});

it('gives the limit and the reset of a test key', () => {
    assert.strictEqual(
        errorMessage('test_daily_limit', { limit: 50, reset_at: '2026-12-20T00:00:00Z' }),
        'This test key has made all its test time stamps for today (50 a day). It can time-stamp again after midnight UTC (2026-12-20T00:00:00Z).'
    );
    assert.strictEqual(errorMessage('test_daily_limit', {}), 'This test key has made all its test time stamps for today. It can time-stamp again after midnight UTC.');
});

it('falls back on the status and on the message of Obsignus', () => {
    assert.match(errorMessage(undefined, undefined, 502), /temporarily unavailable\. Nothing was counted/);
    assert.match(errorMessage('something_new', { message: 'A new refusal.' }, 409), /^Obsignus refused the request\. A new refusal\.$/);
    assert.strictEqual(errorMessage(undefined), 'Obsignus refused the request.');
    // A code named like a property of every object is not a known code.
    assert.strictEqual(errorMessage('constructor', {}, 400), 'Obsignus refused the request.');
    assert.strictEqual(errorMessage('toString'), 'Obsignus refused the request.');
});
