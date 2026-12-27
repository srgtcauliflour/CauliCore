# CauliCore

Offline, lossless file compression and reconstruction for applications, browsers and the command line. The input is bytes. The output is an FC1 binary capsule or a copyable text code. A receiver can restore it without a network.

CauliCore works independently. To carry a capsule as images, pass the binary bytes to [CauliGlyph](https://github.com/srgtcauliflour/CauliGlyph). No optical library is bundled here.

## Try it

With Node.js 20 or newer, run from this directory. No package install required. Choose fresh output paths.

~~~sh
node cli.cjs pack README.md note.ccore
node cli.cjs restore note.ccore restored.md
node cli.cjs pack README.md note.txt --text
node tools/lab.cjs
~~~

Open **dist/CauliCore.html** locally in a browser with Web Crypto and compression streams. Use **Save binary capsule** for the smallest output, or copy the FC1 text. Both representations contain the same data. The lab can load a capsule or a text file. Rename the output with the original extension. Use a real browser if the file viewer blocks scripts.

## Pick a mode

| Mode | How to use it | What the receiver needs |
|---|---|---|
| Automatic | `pack INPUT OUTPUT` | Capsule and matching decoder with the built-in D1 table |
| Standalone without D1 | Add `--no-dict` | Capsule and decoder |
| Shared reference | Add `--base OLD` on both sides | Identical OLD if a delta was selected |
| Blind repair | `repair INPUT OUTPUT 32` and `restore OUTPUT RESULT --base OLD` | A local copy with one changed region spanning at most 32 bytes in the new file |

The repair width includes unchanged bytes between edits. A single pure deletion from the old file can use width zero. Blind repair uses only the target at encoding time. It can fail if the receiver has a different version. Keep a standalone backup.

Automatic mode compares complete capsule sizes. Candidates include raw bytes, repeated spans, numeric sequences, DEFLATE, differences at multiple strides, and D1 tokens. The D1 table stores 127 patterns containing 1,218 bytes of text once per implementation. It favours code and markup. High-entropy input may grow by the 40-byte header. [Benchmarks](RESULTS.md) count capsule bytes and exclude text encoding and the decoder.

## Embed the JavaScript library

Use `require('./caulicore.js')` in Node, or load the same file as a classic browser script and access `globalThis.CauliCore`. The byte API accepts Uint8Array, including Node Buffers. The browser and Node limit is 16 MiB per original or reference.

~~~js
const core = require('./caulicore.js')
async function roundTrip(input) {
  const stats = {}
  const capsule = await core.encode(input, {dictionary: true, stats})
  const printable = core.textCode(capsule)
  return core.decode(core.parseCode(printable))
}
~~~

For shared files use `encode(input, {base})` and `decode(capsule, base)`. For repair use `repair(input, width)`. A failed verification throws. For optional integration, check out both projects side by side and run `node examples/with-glyph.cjs ../CauliGlyph`. The example sends frames in reverse order and compares every restored byte.

## Native C

Build with a C11 compiler and zlib 1.2.9 or newer, including headers. The library uses C99. The native limit is 256 MiB per target or reference. It uses multiple in-memory buffers. Choose a tighter output cap when receiving untrusted capsules.

~~~sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
~~~

Or build directly on systems with a C compiler and zlib.

~~~sh
cc -O2 -std=c11 src/*.c -lz -o caulicore
./caulicore pack README.md native.ccore
./caulicore restore native.ccore native.md --max 1048576
~~~

The native CLI accepts the same options plus `--legacy` on pack for older Foldcast readers and `--max BYTES` on restore. On Windows the C CLI uses narrow paths. Link CMake target `CauliCore::CauliCore` and include [caulicore.h](src/caulicore.h). Call `fc_adaptive`, `fc_repair` or `fc_restore` and release successful buffers via `fc_free`. The original fc_ symbols and foldcast.h include remain available. See [FC1](FC1.md) and [extension modes](FORMAT.md) for the wire format.

## Verification

- `npm test` runs JavaScript, frozen FC1, simulated lab and experimental dictionary checks.
- `node tests/interop.cjs ./caulicore` checks both readers against [fixed FC1 examples](tests/fc1.json) and exercises all eight modes between C and JavaScript.
- `node experiments/d2.cjs` prints the [D2 pilot](RESULTS.md#d2-preset-dictionary-pilot) as JSON. The prototype runs separately from the shipped codec.
- `python3 tests/bench.py ./caulicore` measures sizes with Python 3.9+.
- `python3 examples/one_to_many.py ./caulicore` tests one repair code against several local copies.
- `python3 tools/dictionary.py` regenerates the D1 table. New dictionaries must have a separate version.

The bytes are unencrypted. SHA-256 verifies reconstructed content against the supplied digest. It cannot authenticate the sender. The format omits filenames, permissions and timestamps. Preserve the original until verification succeeds.

## Try the experimental binary transforms

With Node 20+ and a fresh output path, try a file up to 16 MiB. Keep your original. Both ends need this checkout to read DX2 packets. For the usual FC1 compatibility, use the standard CLI above.

~~~sh
node experiments/dx2.cjs pack input.bin trial.bin --no-presets
node experiments/dx2.cjs restore trial.bin copy.bin
node experiments/evaluate.cjs
~~~

The experimental tool tries reversible byte grouping and prediction, checks the result byte for byte before saving, and prints the selected format. It keeps FC1 on ties. Omit `--no-presets` to include three experimental dictionaries. The final command prints [per-file results](RESULTS.md#dx2-binary-transforms-and-compact-presets) as JSON. No app, reference file or network is required. DX2 is a binary research format and may change.

## Try block selection

Use the experimental Node 20+ CLI for mixed binary files up to 16 MiB. Use fresh output paths and keep your original.

~~~sh
node experiments/dx3.cjs pack input.bin trial.bin
node experiments/dx3.cjs restore trial.bin copy.bin
node experiments/blocks.cjs
~~~

The sender compares complete FC1, DX2 and DX3 packets and verifies the chosen one before saving it. A DX3 packet can use a different method for each part of the file. The experimental reader accepts all three standalone formats. Use this checkout on both devices. The standard CLI and browser lab still require FC1. The optional `--no-presets` flag on pack skips DX2 preset trials. The final command prints [benchmark results](RESULTS.md#dx3-block-selection) as JSON. Expect extra encoding time even if the whole-file result wins.

### Choose how DX3 looks for block boundaries

| Pack option | Behaviour |
|---|---|
| Default | Try aligned splits by recursively halving regions. |
| `--fast` | Look for changes in byte patterns and try up to eight cuts per 64 KiB region. This can miss a smaller aligned result. |
| `--best` | Run both searches and keep the smallest complete packet tried. This takes extra time. |

All three compare against whole-file encoding. The options only affect packing. The reader uses the block lengths already in DX3. Either option can be combined with `--no-presets`.

~~~sh
node experiments/dx3.cjs pack input.bin fast.bin --fast
node experiments/dx3.cjs pack input.bin smallest.bin --best
node experiments/dx3.cjs restore fast.bin restored.bin
node experiments/search.cjs
~~~

The final command prints the [boundary search comparison](RESULTS.md#content-aware-dx3-search) as JSON. For the experimental Node API, pass `{search:'fast'}` or `{search:'best'}` to `encode` in [experiments/dx3.cjs](experiments/dx3.cjs).

## Try merging and distant repeats

The experimental DX4 sender looks for identical spans anywhere earlier in the same file. It can reuse them even when an insertion moves the second copy. The receiver reconstructs those spans from bytes already restored. Everything works offline with the same checkout and Node 20+ on both devices. Keep the original, use fresh paths and stay within 16 MiB.

~~~sh
node experiments/dx4.cjs pack input.bin packet.bin
node experiments/dx4.cjs restore packet.bin restored.bin
node experiments/reuse.cjs
~~~

Packing starts with DX3 `--best`, tries joining adjacent regions, then compares a candidate that reuses earlier bytes. The smallest complete packet wins. The CLI prints its format and verifies it before saving. Only a result using a copy instruction requires DX4. Add `--no-presets` to pack to skip the DX2 dictionary trials. For a quicker search, use DX3 `--fast`. The final command prints the [comparison and costs](RESULTS.md#merging-and-distant-repeats) as JSON.

The experimental Node API exports `encode(input, {presets: true})` and `decode(packet)` from [experiments/dx4.cjs](experiments/dx4.cjs). Both return promises. The standard CLI and browser lab continue to use FC1.

## Try selective reuse and byte differences

Use this experimental sender for a file containing multiple versions of similar data. It can skip an exact match when splitting the surrounding region costs too much. For an edited copy it can send a compressed list of byte differences from an earlier part of the same file. The receiver only needs the packet and this checkout. Both devices can stay offline.

With Node 20+, use a file up to 16 MiB, fresh output paths and a retained original.

~~~sh
node experiments/dx5.cjs pack input.bin packet.bin
node experiments/dx5.cjs restore packet.bin restored.bin
node experiments/differential.cjs
~~~

The first command compares whole packets, starting with the DX4 selector. It verifies the result before saving. A tie keeps the older candidate. Only the new difference records require DX5. Both sides should use the experimental CLI above. Add `--no-presets` to pack to disable DX2 dictionary trials. The standard CLI and browser lab still require FC1.

The last command prints the [benchmark](RESULTS.md#selective-reuse-and-byte-differences) as JSON. For the experimental Node API, use `await encode(input)` and `await decode(packet)` from [experiments/dx5.cjs](experiments/dx5.cjs). Use `await compare(input)` for candidate sizes and timings. Encoding may take longer even when the original DX4 choice wins.

### Limit extra compression trials

Use `--bounded` on DX5 pack to reduce the work spent trying independent blocks. The full DX5 search remains the default. Both modes first run DX4 and retain that result when the extra trials cannot improve it. The option combines with `--no-presets`. Restore uses the same command for either mode.

~~~sh
node experiments/dx5.cjs pack input.bin limited.bin --bounded
node experiments/dx5.cjs restore limited.bin restored.bin
node experiments/budget.cjs
~~~

In Node, use `await encode(input, {bounded: true})`. The budget applies to one part of the search. It does not guarantee a runtime or memory ceiling. The final command prints the [size and timing comparison](RESULTS.md#bounded-dx5-search) as JSON.

### Faster encoding options

For already-compressed inputs try `build/caulicore pack photo.jpg photo.fc1 --quick`. The native `fc_quick` function takes the same arguments as `fc_pack` and adds one ordinary DEFLATE trial when useful. It skips D1 and predictors. Reference and text options still work. Choose only one of `--legacy`, `--no-dict` and `--quick`. Full adaptive selection remains the default. All existing current FC1 readers work unchanged. See the [media and TransferMate comparison](RESULTS.md#already-compressed-files-and-transfermate).

Experimental Node DX3–DX5 encoders now reuse identical block trials within a single encode. Keep input bytes unchanged until encoding completes. Pass `{cacheBytes:0}` to disable retention or choose up to 16 MiB. The default is 1 MiB of compressed payload plus nominal entry charges within that budget, with at most 1,024 entries. Raw blocks borrow input slices. This limits cache accounting only. Use `dx5.compare(input).then(result=>console.log(result.cache))` to inspect counters. See [measurements](RESULTS.md#reusing-block-trials) and [TransferMate readiness](STATUS.md).

### Optional TransferMate adapter

The [native adapter](adapters/README.md) reads TM1, TM2, TC1 and TC2. The optional `caulishare` tool defaults to TM2 for existing TransferMate users. For upgraded receivers, `--tc2` tries CauliCore up to 64 GiB and keeps TM2 whenever it is smaller or tied. The largest verified local round trip is 4 GiB plus 17 bytes. TransferMate on iPhone still requires TM2. See [large-file usage and staging requirements](adapters/README.md#large-files) and [integration status](STATUS.md).
