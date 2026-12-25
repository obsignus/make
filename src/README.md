# Obsignus

[Obsignus](https://obsignus.com/) gives files a qualified electronic time stamp, from a qualified trust service provider under the EU eIDAS regulation, and verifies time stamps. A time stamp proves that a file existed, exactly as it is, at a given date and time. It is not a signature: it does not say who wrote or approved the file.

## Connect Obsignus to Make

1. Sign in to your [Obsignus dashboard](https://obsignus.com/dashboard/).
2. In the API tab, create an API key and copy it. A live key starts with `obs_live_`. A test key, which starts with `obs_test_`, makes free test time stamps with no value as proof.
3. In Make, add an Obsignus module to a scenario, click **Create a connection** and paste the key in **API key**.

Make checks the key by reading its quota, which uses no time stamp.

## Modules

- **Time-stamp a file** takes a file from a previous module, for example a contract downloaded from Google Drive or received by email. By default Make computes its SHA-256 hash, and only the hash and the file name are sent to Obsignus: the document itself never reaches Obsignus. With **Time-stamped PDF** set to Yes, a PDF of up to 25 MB is sent instead, and comes back with the time stamp inside it. The module returns the proof bundle, a ZIP file to keep as it is, with the time of the time stamp and the quota of the API key. Each run uses one time stamp.
- **Verify a time stamp** checks a proof bundle as it is, without unzipping it, a time-stamped PDF, an .asics envelope or a .tsr proof: whether the file is unchanged, since when, and whether the time stamp is qualified. For the proof bundle of a hash or a .tsr proof, map the file it time-stamps in **Document**: only its hash is sent. When the bundle also holds that file, next to its proof, **Document** can stay empty. A file mapped there is the one checked. Verifying uses no time stamp.
- **Get quota** returns the time stamps left on the API key, the date until which they are valid, and the daily limit of a test key. It uses no time stamp.
- **Make an API call** sends any request to the [Obsignus API](https://obsignus.com/docs/) with your connection.

## Limits and errors

- A file that cannot be time-stamped as asked (empty, not a PDF, protected with a password, larger than 25 MB for a time-stamped PDF) is refused before anything is sent to Obsignus.
- A problem with the file or the proof raises a data error: with **Allow storing of incomplete executions** on, the run is kept in the incomplete executions and the scenario goes on. A refused request never counts.
- An invalid or revoked API key deactivates the scenario: create a new key and update the connection.
- When the balance is used up or has expired, the run fails with a link to the packs.
- A test key makes a limited number of test time stamps a day, until midnight UTC.
- Obsignus accepts 10 requests per second per API key. Past that, Make pauses the scenario for a while and resumes it.

Obsignus does not keep the files it receives: a PDF time-stamped inside, or a file to verify, is processed in memory.
