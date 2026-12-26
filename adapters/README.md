# Experimental TransferMate adapter

The [C adapter](transfermate.h) pairs CauliCore with the [tested TransferMate codec](https://github.com/srgtcauliflour/TransferMate/tree/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a/Codec). Both endpoints operate offline. The default CauliCore build has no TransferMate dependency. For the optional target, use a separate checkout on Linux with OpenSSL development headers or macOS with Apple's Compression library.

```sh
cmake -S . -B build-adapter -DTRANSFERMATE_ROOT="$PWD/../TransferMate" -DCMAKE_BUILD_TYPE=Release
cmake --build build-adapter --target transfermate_tests
ctest --test-dir build-adapter -R '^transfermate$' -V
```

For the [synthetic media comparison](../RESULTS.md#already-compressed-files-and-transfermate), run `python3 experiments/media.py` and `build-adapter/transfermate_tests build/media/*`. The test helper accepts extra files up to 4 MiB each. The adapter also supports larger files using the original streaming path.

## Host contract

- Link the CMake target `caulicore_transfermate`. It includes TMCodec.c. If your project already builds that file, compile adapters/transfermate.c directly with CauliCore and the existing TMCodec instead. Avoid duplicate symbols.
- Provide a stable seekable binary stream and a UTF-8 basename. The adapter seeks to the beginning. The caller retains the input. Supply valid output pointers. Close the returned temporary file after use. Never use a header alone to create an output path.
- Call `cc_tm_encode` with `supports_tc1=false` for existing TransferMate or unknown receivers. Only enable TC1 for a recipient explicitly known to support it and the sender's TM2 methods. The adapter has no discovery or network protocol. Apple TM2 can use LZMA, which the Linux TMCodec cannot read.
- Use `cc_tm_inspect` for an untrusted preview of original size and filename. Apply the host's storage, expansion and filename policies. Call `cc_tm_decode` with the allowed original byte count. Recheck the returned metadata before export. On failure no stream is returned. On success it is rewound and verified. The caller still needs collision-safe file creation, protected storage and cleanup.
- Pass a progress callback to cancel by returning false. Counts are per phase and may restart for the inner packet. FC1 computation is synchronous and cannot be interrupted inside a single native call. Run on a worker. The 4 MiB trial cutoff limits original size only. Temporary disk use, scratch buffers and runtime overhead need device measurements.

## TC1 draft wire format

`TC1.00020000.TM2.…` describes an original of 131,072 bytes. The prefix consists of TC1, a dot, eight lowercase hexadecimal digits for original size and a dot. The remainder is a complete TM2 code for one self-contained **binary FC1 packet**, using the original filename. The envelope costs 13 ASCII characters. ASCII spaces, tabs, CR and LF may wrap the text. A leading UTF-8 BOM is accepted.

The encoder always tries normal TM2 first. With explicit support and input at most 4 MiB it also packs adaptive FC1 without a reference, then encodes that packet through TM2. Only a strictly shorter complete TC1 result wins. Ties, failed optional trials and oversized inputs keep TM2. Cancellation stops the operation. TM1 is read-only. Raw FC1 text, reference-dependent packets and DX formats are outside this protocol.

The receiver caps the declared size at 4 MiB and the caller's limit, and caps the inner packet at the declared size plus 40 bytes. TM2 verifies the filename and packet together. FC1 verifies the reconstructed content and the adapter checks the exact original length. These checks detect corruption but provide no authentication or confidentiality. Preserve the entire prefix. Extracting just the inner TM2 text would restore an FC1 packet under the original name. Ordinary TM2 files are never unwrapped by content sniffing.

## Linux measurements

| Fixture | TM2 characters | Selected characters | Selected format |
|---|---:|---:|---|
| Repeating ramp, 128 KiB | 1,091 | 122 | TC1 |
| Duplicate-image ZIP | 699,207 | 349,627 | TC1 |
| Mixed ZIP | 649,909 | 649,775 | TC1 |
| PNG | 349,376 | 349,357 | TC1 |
| JPEG | 47,648 | 47,648 | TM2 |
| MP4 | 252,461 | 252,461 | TM2 |
| HTML | 163 | 127 | TC1 |

All entries restored the original bytes and name. The ramp and duplicate archive are deliberate positive controls. The small PNG and mixed ZIP savings may be poor trade-offs on a phone. Current selection considers transmitted size alone. The app's scanner, UI, file export and QR thresholds are unchanged.
