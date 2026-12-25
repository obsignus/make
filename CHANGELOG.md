# Changelog

## Unreleased

First version of the Make app of the Obsignus API.

- Time-stamp a file gives a file of any type and size a qualified electronic time stamp by its SHA-256 hash, computed in Make, and returns the proof bundle as a file. With Time-stamped PDF, a PDF of up to 25 MB comes back with the time stamp inside it.
- Verify a time stamp checks a proof bundle as it is, a time-stamped PDF, an .asics envelope or a .tsr proof with its file.
- Get quota returns the time stamps left on the API key, the date until which they are valid and the daily limit of a test key.
- Verify a time stamp checks a proof bundle that also holds the file it time-stamps, next to its proof (`devis.pdf` and `devis.pdf.tsr`), such as the examples of the Obsignus website or a folder zipped again with the file. It said that such an archive was not a proof bundle. The hash of the file is computed in Make, and the file is not sent to Obsignus; `checked.document` says that the file is the one in the bundle. A file mapped in the Document field goes first.
- An archive too large to be a proof bundle gets a message that says how to check a bundle kept with a large file.
- File names with accents are read correctly in an archive that does not declare them as UTF-8, such as one made by the Finder of macOS.
- Verify a time stamp asks for the file when the one mapped in the Document field arrives without data. With an .asics envelope, it checked the copy in the envelope instead, and could answer `intact`.
