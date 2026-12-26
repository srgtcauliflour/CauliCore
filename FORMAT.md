# CauliCore 0.3 interoperability notes

FC1.md describes the original 40-byte capsule, text encoding, modes 0–3 and limits. All integers below are little-endian. Old readers require the --legacy switch when encoding. New readers retain the original framing and accept four additional modes. Verify the target SHA-256 before releasing output.

| Mode | Body after the 40-byte header |
|---|---|
| 4 | A zlib-wrapped DEFLATE stream of the original bytes. |
| 5 | The D1 token stream. |
| 6 | A zlib-wrapped DEFLATE stream of D1 tokens. |
| 7 | A stride byte S from 1, 2 or 4, then zlib-wrapped DEFLATE of differences. Restore by adding the output byte S positions back, modulo 256, using zero before the start. |

DEFLATE encoders can produce different valid streams. Require a complete single stream, no trailing data, and enforce the decoded limit during decompression. Modes 4 and 7 must inflate to the exact target length N. Mode 6 inflates to at most 2N bytes and must expand to N bytes.

### D1

The canonical table is the JSON array in caulicore.js. Its compact ASCII JSON SHA-256 is 6c55869b9fd1a9a3cd291a079f0b54cd36cfb12a5fee4504287b1c72271db915. The mode fixes the dictionary version. tools/dictionary.py regenerates both C and JS tables. Bytes 0–127 are literal. Bytes 128–254 refer to table indices 0–126. Byte 255 escapes one literal byte from 128 through 255. Reject a missing or low-valued escaped byte. The current encoder chooses the longest match and keeps the lowest index on a tie. No personal file index is consulted.
