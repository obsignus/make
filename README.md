# Obsignus for Make

The [Make](https://www.make.com) app of the [Obsignus API](https://obsignus.com/api/): it gives files a qualified electronic time stamp, from a qualified trust service provider under the EU eIDAS regulation, and verifies time stamps. By default only the SHA-256 hash of a file is sent to Obsignus, computed in Make: the document itself never reaches Obsignus.

A time stamp proves that a file existed, exactly as it is, at a given date and time. It is not a signature: it does not say who wrote or approved the file.

## Modules

| Group | Module | Obsignus API |
| --- | --- | --- |
| Time stamps | Time-stamp a file | `POST /v1/timestamp` |
| | Verify a time stamp | `POST /v1/verify` |
| Account | Get quota | `GET /v1/quota` |
| Other | Make an API call | any path under `https://api.obsignus.com` |

Time-stamp a file computes the SHA-256 hash of the mapped file in Make and sends it to `POST /v1/timestamp` with the file name, as multipart/form-data. With **Time-stamped PDF** set to Yes, it sends the PDF itself, of up to 25 MB, which comes back with the time stamp inside it. It returns the proof bundle as a Make file, as Obsignus made it, with the time of the time stamp, its level and format, and the quota of the API key from the `X-Quota` headers.

Verify a time stamp reads the proof as it is: a proof bundle without unzipping it, a time-stamped PDF, an `.asics` envelope or a `.tsr` proof. A time-stamped PDF is sent itself. Otherwise the module sends the time-stamp token with the SHA-256 hash of the file it covers, computed in Make: the file mapped in **Document** or, when that field is empty, the file in the envelope or the one kept in the bundle next to its proof (`devis.pdf` and `devis.pdf.tsr`).

The connection asks for an Obsignus API key, created in the API tab of the [Obsignus dashboard](https://obsignus.com/dashboard/), and checks it against `GET /v1/quota`, which uses no time stamp. The key is sent only to `api.obsignus.com`.

## How it behaves

- Each time stamp uses one from the balance of the API key. A refused request and a failure on the side of Obsignus count for nothing. Verify a time stamp and Get quota are free.
- A test time stamp says so in its output, with **Test time stamp** set to true and a note: it has no value as proof.
- A file that cannot be time-stamped as asked (empty, not a PDF, protected with a password, over 25 MB for a time-stamped PDF) is refused before anything is sent to Obsignus. So is a file that is no proof of Obsignus, or a proof bundle of a hash without its file.
- The error codes of Obsignus decide the Make error type. A problem with the file or the proof (`file_empty`, `pdf_unreadable`, `signature_unreadable` and the like) raises a `DataError`, which Make can keep as an incomplete execution. A revoked key raises `InvalidAccessTokenError`, which deactivates the scenario. Obsignus answers `429` both for the rate limit and for the daily limit of a test key: `rate_limited` stays a `RateLimitError`, which Make retries after a pause, and `test_daily_limit` becomes a `RuntimeError`, since retrying before midnight UTC cannot help. `5xx` answers are `ConnectionError`s, which Make retries.
- The custom IML functions of Make have neither a `crypto` nor a `zlib` module. The app computes SHA-256 and reads ZIP archives in plain JavaScript, in custom IML functions with their tests (`src/functions`): `sha256Hex`, `inflateRaw` (DEFLATE, after zlib's reference decoder), `readZip`, `fileKind`, `openProof`, `timestampRequest`, `timestampResult`, `verifyRequest` and `errorMessage`, which holds the messages of the error codes.

Every request carries `User-Agent: make-obsignus/1.0`. Mention it when you contact support: it tells your requests apart in the logs of the API. The full reference is in the [API documentation](https://obsignus.com/docs/).

## Development

The source follows Make's local development layout: `src/makecomapp.json` lists the components and their files, and the Make Apps Editor for VS Code can open it. `scripts/make-app.mjs` checks the files, runs the tests of the IML functions in Node and deploys them through the [SDK Apps API](https://developers.make.com/api-documentation/api-reference/sdk-apps), with no dependencies:

```bash
node scripts/make-app.mjs check
node scripts/make-app.mjs deploy --icon
```

Deploying needs a Make API token with the `sdk-apps:read` and `sdk-apps:write` scopes, in `MAKE_API_TOKEN` or in `.secrets/apikey` (ignored by git). `branding/make-logo-512.png` is the logo: Make paints its transparent areas in the theme colour `#A4282B` and its black areas in white.

## Licence

MIT
