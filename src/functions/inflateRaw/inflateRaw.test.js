// The text the vectors hold: 400 words picked by a linear congruential generator, as below.
const WORDS = ['proof', 'bundle', 'time', 'stamp', 'hash', 'file', 'qualified', 'verify', 'token', 'journal', 'attestation', 'sha256', 'zip', 'pdf', 'envelope'];
const TEXT = (() => {
    const words = [];
    for (let i = 0, x = 1; i < 400; i++) {
        x = (x * 75 + 74) % 65537;
        words.push(WORDS[x % 15]);
    }
    return Buffer.from(words.join(' ') + '\n');
})();
// Deflated with zlib at level 9, as Python's zipfile does for the bundles of Obsignus: one
// dynamic Huffman block, then the same text with the fixed code only.
const DYNAMIC = Buffer.from('dVZRcoNACP3vKTxDZ9r72HGd2Bq1xmSmPX2zwMID7EcS3WUfD3iwKcujzOtWutIexmku3aW/Xbrb0V+37nO970s/y5uaHdO1dB/3ZXhaP8o+jT/d7dK/vr27nW0YFaA/jvIEOaZ16X4nAyaHx/pVFvGx7es6ynczItD2En+rF+EgP4TZ+BB09cjwQI3ClCORHkF83/t5GqcyNDCGqPuaibYTDWSBfHAwBOnCxvzQguMP2aD4ZZNXkC+eIn/gvz5aGJJn3koUJDXkrJ7DUtb3als/6FuN64d1w+hCynyzu0TeZYW3PQKyAmFWIhwOK6hu17VUsxOhaXD0FezAhybTS5w38ayqoRmSRRIDljQIDMuPwlbkCpMSHw4Q35NWrkDsWw6owoFL7ADnGbqGgYx5IkVf1h+cLMq7C0hy0pCTzom5ubGnJgiCBAn46F28dtjPM+SeRKlQOiugp1wz4ibC8K7w9bMT1ePnqAldT4gBLWI7+NxRJsgGSguUU6FQc6ZVAUVr3iRz7AZ/JfgR7CbNSVeUdPNE/eE9kJra1cbBK0tmALOvhnwyNs0iKE4EhlePK2gihdeakx9X3OrjjRgUOhPM1dIlUucS5sjdoYM0tVANI86O6njw1TuZman/TDEuACRjbQkhmfxlKIQKawGFdLt1kDw2RCpju40SNetAY4fthNnMbdzis2TpnWMhhXr9N1/gesH/CSEJQZnkwNakv1Fnbr46pcVRglMZRxGtv/wB', 'base64');
const FIXED = Buffer.from('S80rS83JL0hVSIUx0jJzUhUyEoszFIpLEnMLFLLyS4vyEnOgPLiykszcVIWk0rwUoOqy1KLMtEqF4oxEI1MzFJmClDS4AYklJalAQ0oy8/MUqjIRBoMtLMnPTs2D2lFQlJ+fBiVhisCGwjjoNMgWqBugFNhMmHvARoNshBiP5DSwN6Fa0J0HNqKwNDEnMy0zNQVmGMQIkDw8JGAy6AqgAmA7IJ4BG4nibeTwAQuguB8pNMD+h0pCRJDdi6wLbB+S/SAmwhvQcIZIYTgBGjRgy0D6kKMSxAepBWFku+GKQRiSbiCmQx2FsBtiHYbjUUIFIo1qArKrkBImyCEQ70BSEEgaJIYRZ1gSGtxzYAJNHZId8MBETeIQSWS98NQAUwhWgZEYkKMULYEhRz9ywoabDDIGI+DRNIDdiyUrgwyC2A3VAE/hSG5BzwEoNiPlGohBCJdjOApMIPIHJLDA4Y7iIWiYwEzGSOdglyOsQbBgCQJsJFISQPU9in8RmlHLM2S3YyRKuFHwsgIpT6FkRmRJZGMgslD3opadyKkHtRxFJHS4DqgCsCBydkANO3BIgNUgRS2SkzEiCjnNIdIq1FBk1RBJsHLk3IBaJaAWwSglDZZckYpR86CnP+R6ACNTo8QNivFwV0JcgFT2gbyMpdhEqEBLcdAEhlz1oEQohqOQqzWU5AeJcUT8oCqCGIqUM5GUw1WiBCS8XEIOI5Q6NAWaqaFORSviEFrhxQNq7GEpMzHyHyLFoHgA2TGIbInkJUTyhxYKaDEMj0Coo2G1DrLjkTMERjTCaiMMpyFyIMJ1yNkJOTQxszHMf4jAgtc5CC+hxReu8gWpekFuJ6AFAlrKBFuAEIPmb+R0hlK+oqQ09KIEuVRGLorA4lwA', 'base64');

it('decodes a dynamic Huffman block', () => {
    assert.strictEqual(DYNAMIC[0] >> 1 & 3, 2);
    assert.ok(inflateRaw(DYNAMIC, TEXT.length).equals(TEXT));
});

it('decodes a fixed Huffman block and a stored block', () => {
    assert.strictEqual(FIXED[0] >> 1 & 3, 1);
    assert.ok(inflateRaw(FIXED, TEXT.length).equals(TEXT));
    const stored = Buffer.concat([Buffer.from([1, 5, 0, 0xfa, 0xff]), Buffer.from('Hello')]);
    assert.strictEqual(inflateRaw(stored, 5).toString(), 'Hello');
});

it('refuses damaged data and a size other than announced', () => {
    assert.strictEqual(inflateRaw(DYNAMIC, TEXT.length - 1), null);
    assert.strictEqual(inflateRaw(DYNAMIC, TEXT.length + 1), null);
    assert.strictEqual(inflateRaw(DYNAMIC.subarray(0, 100), TEXT.length), null);
    assert.strictEqual(inflateRaw(Buffer.from([0xff, 0xff, 0xff]), 10), null);
});
