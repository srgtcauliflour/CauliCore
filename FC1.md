# FC1 wire format

Offsets are zero-based. Integers are unsigned little-endian unless specified. A capsule contains exactly one object. The enclosing file or channel supplies its total length. Enforce input and output limits before allocating. No code from the sender is executable.

| Offset | Size | Field |
|---:|---:|---|
| 0 | 3 | ASCII FC1 |
| 3 | 1 | Mode 0 through 3 |
| 4 | 4 | Target byte count N |
| 8 | 32 | SHA-256 of the complete target bytes, raw digest |
| 40 | variable | Mode-specific body |

Text is the four ASCII characters FC1. followed by unpadded Base64url of the entire binary capsule, including its magic. The character count is 4 + ceil(8 × capsule bytes / 6). Writers do not insert whitespace. Readers may ignore ASCII space, tab, CR and LF after the prefix. Reject invalid symbols, incomplete sextets and nonzero padding bits. Binary mode bytes are 0 to 3, so they cannot equal the text separator.

## Mode 0 • literal

Exactly N bytes follow the header.

## Modes 1 and 2 • recipes

Mode 2 starts with SHA-256 of the required reference (32 bytes at offset 40). Check before decoding. Mode 1 has no reference. Read commands to the end, starting at offset 72 or 40 respectively. An empty list can represent an empty target. Reject zero lengths, unknown opcodes, overrun, truncation, unused trailing data and any final length different from N.

Each command begins with a one-byte opcode and a length L in bytes. Lengths and integer arguments are canonical unsigned LEB128, 7 low bits per byte, least significant group first. Set the high bit on all but the final group. Use at most five bytes and values no larger than 2^28. The native decoder may read up to 29 bits before applying bounds.

| Opcode | Body | Action |
|---:|---|---|
| 0 | L bytes | Append verbatim |
| 1 | Distance D | Repeat L bytes from D bytes behind the write cursor. Advance one byte at a time, allowing overlap. Require 1 ≤ D ≤ bytes already written. |
| 2 | Offset P | Copy L bytes from absolute reference offset P. Mode 2 only. Validate the complete range. |
| 3 | Two little-endian uint32 values U,V | Emit L/4 words starting at U with constant increment V−U modulo 2^32. Require L divisible by 4 and at least 8. |

After decoding, compare SHA-256 to the target digest. Return no output on failure. The greedy encoder compares complete capsule sizes, preferring standalone on a tie. Other implementations may choose any valid encoding.

## Mode 3 • blind repair

Body bytes 40–43 and 44–47 contain two locator checksums. The remaining W bytes are parity. Require 0 ≤ W ≤ N. The target X, reference Y and candidate Z are arrays of unsigned bytes.

For r equal to 0x9e3779b1 and 0x85ebca77 respectively, store the sum over i from 0 to N−1 of X[i] × r^i, modulo 2^32. These fast checks are only candidate filters. When W > 0, parity[j] is the XOR of all X[i] where i modulo W equals j. W = 0 has no parity.

Let M be the reference length. Define K = M − (N − W). Reject a negative K. For each hypothetical start S from zero through N−W, take the first S reference bytes, omit K bytes, and align the remaining reference suffix with the end of the target. That leaves W unknown output bytes. The missing positions cover each parity column exactly once, so XORing away the known bytes recovers each one uniquely for that start. With zero width, only the unknown deletion location needs to be found.

An efficient decoder starts with S = 0. Copy Y[K..M) to Z[W..N), then take the parity bytes and XOR away this suffix by column to get Z[0..W). Calculate both checksums. At each start, if both match, verify the complete candidate with SHA-256. Return a verified candidate only. Stop after the final start or 16 unsuccessful digest checks. Identical consecutive candidates can skip repeated checks. The cap bounds work but can reject a valid input in pathological cases.

To advance from S to S+1, save the old byte a = Z[S] and let b = Y[S]. Set Z[S] to b. If W > 0, XOR Z[S+W] with a XOR b. Those are the only positions that change. For each changed index i update both checksums by (new byte − old byte) × r^i modulo 2^32. Advance the powers by one multiplication per cursor per step. The search uses linear time with bounded digest attempts and a target-sized buffer. The reference need not be known at encoding time.

### Worked miniature

Target ABCDE, width two, has parity columns 0x47 and 0x06. A receiver with AxyDE takes A and DE as the prefix and suffix at S = 1. Column 1 recovers B by XORing 0x06 with D. Column 0 recovers C by XORing 0x47 with A and E. A receiver with ADE instead can reconstruct the very same target at the same start while skipping zero bytes. The checksums and digest select the right candidate.

### Progressive doubling experiment

For positive W and 2W ≤ N, parity at width W is the XOR of the first and second halves of the width-2W parity. Send only the second half to upgrade. XOR it into the old W bytes to recover the first half, then append it. The 48-byte header and locators stay fixed. This is demonstrated in examples/one_to_many.py. The extra bytes must be associated with the correct target and width externally. FC1 does not yet specify an extension frame.

## Limits

The reference implementation caps N and M at 268435456, and binary capsules at 268435504 bytes. Tighter local limits are permitted. Digest checks detect unintended output changes, without authenticating a sender. Always treat restored data as untrusted.
