# CauliCore and TransferMate readiness

26 December 2026 · [CauliCore milestone](https://github.com/srgtcauliflour/CauliCore/commit/ba0e13d4c26045ac7d1c591d2c36c06849799182) · [TransferMate snapshot](https://github.com/srgtcauliflour/TransferMate/tree/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a)

**Standalone FC1 works. TransferMate integration is still pending.** This assessment counts three of six checkpoints complete for a first integrated release. The checkpoints have different costs. Half the checkpoints does not imply half the engineering time. No TransferMate files changed.

| Checkpoint | Status | Evidence or remaining work |
|---|---|---|
| Offline binary and printable reconstruction | Complete | FC1 C and JavaScript round trips, length and SHA-256 checks |
| Adaptive compression and optional references | Complete | Raw, recipes, DEFLATE, D1, prediction, exact base and bounded contiguous repair scenarios |
| Interoperability and baseline measurements | Complete | Frozen vectors, rejection tests, portable C comparison with TM2, synthetic media and cache measurements |
| TransferMate codec routing and file metadata | Pending | Add a reader and sender path, retain TM1/TM2 compatibility, validate and bind filenames to the content |
| Mobile resource management | Pending | Bound memory, preserve cancellation, handle low storage, verify before export and preserve streaming for large files |
| iPhone acceptance | Pending | Build and test real devices offline, including QR capture, paste, file import, failed restores and backward compatibility |

DX2–DX5 are separate research formats. Experimental Node encoders and test C readers do not constitute a native mobile implementation. CauliGlyph optical transport is a separate project.

## What the current app can do

[TransferMate](https://github.com/srgtcauliflour/TransferMate/blob/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a/App/Main.m) already converts local files offline, restores TM1/TM2, exports text files and supports inline codes up to 262,144 characters. QR generation is limited to 800 characters. This limits the displayed code, independent of the streaming file path.

The [scanner](https://github.com/srgtcauliflour/TransferMate/blob/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a/App/Scanner.m) filters out FC1. Paste and text import also encounter the [TM codec](https://github.com/srgtcauliflour/TransferMate/blob/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a/Codec/TMCodec.c) header check. Linking the library alone changes none of these paths. An ordinary TM2 transfer of a binary capsule returns that capsule. Automatic unwrapping would need an explicit format signal to avoid changing files that users intended to send intact.

## What a first integration could deliver

- Use native FC1 for small self-contained files. Compare complete transport lengths including names and framing. Keep TM2 whenever it wins or the recipient lacks support.
- Give reference-assisted recovery its own explicit workflow. Require the matching local base for delta mode. Repair needs a compatible local copy and the specified contiguous edit model.
- Use FC1 only within a tested mobile budget. The C ceiling is 256 MiB and the JavaScript ceiling is 16 MiB. Both allocate multiple buffers. These are library limits, separate from TransferMate's streaming path.
- Keep file integrity distinct from sender authentication and encryption. The FC1 digest detects reconstruction errors. It provides neither secrecy nor proof of origin.

In the [Linux comparison](RESULTS.md#already-compressed-files-and-transfermate), a 128 KiB repeating ramp took 80 FC1 characters versus 1,091 TM2 characters. The ordinary JPEG took 50,822 versus 47,648. Only the ramp and HTML controls fit the app's QR threshold in FC1 text. No general one-QR photo or video transfer, animated frame collection or CauliGlyph scanning is available through this work. Apple-specific LZMA could change the comparison.

**Recommended next milestone** — build a small, versioned, filename-preserving C adapter with automatic TM2 fallback and tests for malformed input, unsupported receivers, output limits and failed verification. Keep the app unchanged until the adapter passes those checks.
