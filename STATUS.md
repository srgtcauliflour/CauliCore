# CauliCore and TransferMate readiness

28 December 2026 · [CauliCore milestone](https://github.com/srgtcauliflour/CauliCore/commit/61549e7f9d860ba801197c92a3b15d76f0c21b50) · [TransferMate snapshot](https://github.com/srgtcauliflour/TransferMate/tree/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a)

**Standalone FC1 and the optional [TC1/TC2 adapter](adapters/README.md) work in native tests. The app remains unchanged.** This assessment counts three of six checkpoints complete for a first integrated release. The checkpoints have different costs. Half the checkpoints does not imply half the engineering time. The fourth checkpoint is partially complete.

| Checkpoint | Status | Evidence or remaining work |
|---|---|---|
| Offline binary and printable reconstruction | Complete | FC1 C and JavaScript round trips, length and SHA-256 checks |
| Adaptive compression and optional references | Complete | Raw, recipes, DEFLATE, D1, prediction, exact base and bounded contiguous repair scenarios |
| Interoperability and baseline measurements | Complete | Frozen vectors, rejection tests, portable C comparison with TM2, synthetic media and cache measurements |
| TransferMate codec routing and file metadata | Partial | Native TC1 and TC2 selection, filename checks, TM1/TM2 reading and verified staging implemented. The iPhone app still needs routing and UI changes. |
| Mobile resource management | Pending | Bound memory, preserve cancellation, handle low storage, verify before export and preserve streaming for large files |
| iPhone acceptance | Pending | Build and test real devices offline, including QR capture, paste, file import, failed restores and backward compatibility |

DX2–DX5 are separate research formats. Experimental Node encoders and test C readers do not constitute a native mobile implementation. CauliGlyph optical transport is a separate project.

## What the adapter adds

The [new native comparison](adapters/README.md#linux-measurements) includes identical filenames and full framing. TC1 reduced the 128 KiB ramp from 1,091 to 122 characters. Both JPEG and MP4 stayed on TM2. The earlier raw FC1 figures below exclude filenames. For existing receivers select legacy mode. TC1 is opt-in and limited to 4 MiB of original data. The [large-file API](adapters/README.md#large-files) adds TC2 trials through 64 GiB for upgraded receivers. Linux verified 4 GiB plus 17 bytes. The legacy API still streams large files through TM2.

## What the current app can do

[TransferMate](https://github.com/srgtcauliflour/TransferMate/blob/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a/App/Main.m) already converts local files offline, restores TM1/TM2, exports text files and supports inline codes up to 262,144 characters. QR generation is limited to 800 characters. This limits the displayed code, independent of the streaming file path.

The [scanner](https://github.com/srgtcauliflour/TransferMate/blob/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a/App/Scanner.m) filters out FC1. Paste and text import also encounter the [TM codec](https://github.com/srgtcauliflour/TransferMate/blob/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a/Codec/TMCodec.c) header check. Linking the library alone changes none of these paths. An ordinary TM2 transfer of a binary capsule returns that capsule. Automatic unwrapping would need an explicit format signal to avoid changing files that users intended to send intact.

## What a first integration could deliver

- Use native FC1 for small self-contained files. Compare complete transport lengths including names and framing. Keep TM2 whenever it wins or the recipient lacks support.
- Give reference-assisted recovery its own explicit workflow. Require the matching local base for delta mode. Repair needs a compatible local copy and the specified contiguous edit model.
- Use FC1 only within a tested mobile budget. The C ceiling is 256 MiB and the JavaScript ceiling is 16 MiB. Both allocate multiple buffers. These are library limits, separate from TransferMate's streaming path.
- Keep file integrity distinct from sender authentication and encryption. The FC1 digest detects reconstruction errors. It provides neither secrecy nor proof of origin.

In the [Linux comparison](RESULTS.md#already-compressed-files-and-transfermate), a 128 KiB repeating ramp took 80 FC1 characters versus 1,091 TM2 characters. The ordinary JPEG took 50,822 versus 47,648. Only the ramp and HTML controls fit the app's QR threshold in FC1 text. No general one-QR photo or video transfer, animated frame collection or CauliGlyph scanning is available through this work. Apple-specific LZMA could change the comparison.

**Recommended next milestone** — integrate the adapter into a TransferMate development branch. Keep TM2 sending as the default. Route TC1 and TC2 through scanner, paste and file import, handle storage and cancellation, and verify old and new receivers on iPhone. Ensure the entire TC1 or TC2 prefix survives round trips. Benchmark Apple compression and peak memory before raising the cutoff.
