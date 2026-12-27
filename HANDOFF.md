# CauliCore engineering handoff

**Owner** [SrgtCauliflour](https://github.com/srgtcauliflour) · **Repository** [CauliCore](https://github.com/srgtcauliflour/CauliCore) · **Snapshot** 28 December 2026 · **Package** 0.3.0

This document describes the [reviewed implementation at c628744](https://github.com/srgtcauliflour/CauliCore/tree/c6287441c7a87fd4b64dd13821253719fdd1608e). The handoff itself came later. Check the current branch, changes since this revision and [Actions](https://github.com/srgtcauliflour/CauliCore/actions) before resuming.

## 1. Start here

**The objective is to make an exact file reappear on a disconnected device from the smallest practical description.** The strongest test is a recipient with only the agreed software and a code they could carry on paper. A second, explicitly labelled option can exploit material the recipient already owns. The user calls the experience “digital teleportation”.

**Current milestone** — [61549e7](https://github.com/srgtcauliflour/CauliCore/commit/61549e7f9d860ba801197c92a3b15d76f0c21b50) adds [TC2 and caulishare](adapters/README.md#large-files). [CI](https://github.com/srgtcauliflour/CauliCore/actions/runs/52117645178). Explicitly upgraded receivers can use 1 MiB independent FC1 records through 64 GiB. The legacy boolean API never emits TC2. TransferMate itself is unchanged. Use the default TM2 path for current phones.

A Linux stress test restored 4 GiB plus 17 bytes exactly. A 64 MiB random file kept TM2. Use a disk-backed TMPDIR and budget staging space separately from RAM. Test high-entropy media and low storage on physical devices before enabling large trials by default.

**Previous milestone** — [a95659c](https://github.com/srgtcauliflour/CauliCore/commit/a95659cc2d7358c3f7e4c7b5305d07e39b02c772) adds the optional [TransferMate adapter](adapters/README.md). [CI](https://github.com/srgtcauliflour/CauliCore/actions/runs/51940604217) checks it against the pinned TransferMate checkout. See [status](STATUS.md). No TransferMate source changed. Existing builds omit this target unless TRANSFERMATE_ROOT is set.

Unknown recipients get TM2. Explicitly compatible recipients can get TC1 when smaller, up to 4 MiB of original data. Both codes carry the original name. Linux tests cover TM1, exact TM2 fallback, damaged outer and inner data, UTF-8, cancellation, limits and intentional FC1 files. The optional generated media suite and GCC address and undefined behaviour checks passed locally with leak detection disabled. Never pass just the inner TM2 part to the app. The TC1 wrapper signals a second decode.

**Previous milestone** — [ba0e13d](https://github.com/srgtcauliflour/CauliCore/commit/ba0e13d4c26045ac7d1c591d2c36c06849799182) adds per-encode block reuse and native `fc_quick` / `--quick`. [Actions](https://github.com/srgtcauliflour/CauliCore/actions/runs/51939431258) · [Usage](README.md#faster-encoding-options) · [TransferMate status](STATUS.md). The wire format, default FC1 selector and readers are unchanged. The new C symbol is additive.

Run `npm test`, CTest, the native interop suite and `node experiments/cache-bench.cjs`. All 106 cached comparisons retained identical packets. See [costs](RESULTS.md#reusing-block-trials) and [synthetic media reproduction](RESULTS.md#already-compressed-files-and-transfermate). Quick matched full FC1 on five compressed fixtures but lost on HTML. The optional TransferMate example needs its own sibling checkout. No app changes or iPhone measurements yet.

**Previous experiment** — [a0426a0](https://github.com/srgtcauliflour/CauliCore/commit/a0426a0e0784613fae4d465a5406d05e8cf63b3b) adds an [optional budget](README.md#limit-extra-compression-trials) for independent block trials in DX5. [Windows, macOS and Ubuntu passed](https://github.com/srgtcauliflour/CauliCore/actions/runs/51938051286). The CLI accepts `--bounded` and the API accepts `{bounded:true}`. It keeps the complete DX4 baseline. Full DX5 stays the default. No reader changes are required.

Run `node experiments/budget.cjs` for the [53-file comparison](RESULTS.md#bounded-dx5-search). Locally all 53 selections restored exactly. The bounded pass added 21 bytes in total against full DX5, reducing independent trials from 1,553 to 180. The common DX4 pass still took 6.016 of the estimated 6.94 seconds for bounded encoding. The C test reader verified all 27 bounded DX3–DX5 selections. The limit covers independent trial input lengths only. Timing and RSS remain workload-specific.

**Previous experiment** — [3c736d9](https://github.com/srgtcauliflour/CauliCore/commit/3c736d98d31a364a028a1188777ec989b69cf098) adds [selective reuse and compressed differences](RESULTS.md#selective-reuse-and-byte-differences). [Windows, macOS and Ubuntu passed](https://github.com/srgtcauliflour/CauliCore/actions/runs/51904252883). The [DX5 CLI](README.md#try-selective-reuse-and-byte-differences) compares DX4 with two paths over proposed regions. Only method 6 needs the DX5 reader. Its source is an earlier span within the reconstructed file. The C peer reads DX5 for tests. FC1 and the shipped applications remain unchanged.

Run `npm test`, CTest with Node, `node experiments/differential.cjs` and `node tests/dx5.cjs build/dx2_planes --limit`. All 40 synthetic inputs restored exactly on Node 24 and nine improved over DX4. The 14,173 bytes saved came mostly from one large revision. Two separate source-history inputs retained FC1. The C reader verified the 16 selected DX3–DX5 results. Both readers rejected 20 malformed inputs and passed the 16 MiB output boundary test. GCC address and undefined behaviour checks passed with leak detection disabled. This is an opt-in experiment with extra encoding cost. Phone resource use and archive workloads remain open.

**Previous experiment** — [6db37cd](https://github.com/srgtcauliflour/CauliCore/commit/6db37cd148b0c4de625f65bea43dd21061f3796b) adds [merging and distant repeats](RESULTS.md#merging-and-distant-repeats). [Windows, macOS and Ubuntu passed](https://github.com/srgtcauliflour/CauliCore/actions/runs/51902846688). The [DX4 CLI](README.md#try-merging-and-distant-repeats) compares DX3 best, merged content regions and exact copies from earlier in the same output. No external reference is needed. Only the new copy method requires DX4. The C test reader accepts these packets. The production C ABI, browser lab and FC1 format remain unchanged.

Run `npm test`, CTest with Node, `node experiments/reuse.cjs` and optionally `node tests/dx4-limit.cjs build/dx2_planes`. Local Node 24 selected 33 exact results, including four DX4 packets. On the seven fresh synthetic files, three had gains totalling 44,976 bytes. The remaining four kept DX3 best. Both readers rejected 17 malformed packets and passed the 16 MiB source-offset test. GCC address and undefined behaviour checks passed with leak detection disabled. The merged search adds CPU cost and the greedy matcher can miss savings. Data from physical phones and real archives is still missing.

**Previous experiment** — [621cd2a](https://github.com/srgtcauliflour/CauliCore/commit/621cd2a45a4dfeac7af1544923f7315074269ae3) adds [content-aware search](RESULTS.md#content-aware-dx3-search). [Actions run](https://github.com/srgtcauliflour/CauliCore/actions/runs/51901849433). The [DX3 CLI](README.md#choose-how-dx3-looks-for-block-boundaries) accepts `--fast` for sampled cuts or `--best` to try both searches. Default aligned selection, existing receivers, production FC1 and D1 are unchanged. The fast-only `blocks` helper can return null when a single region has no detected change. Use `encode` to include the whole-file fallback.

Run `npm test`, CTest with Node, `node experiments/search.cjs` and optionally `node tests/dx3-limit.cjs build/dx2_planes fast`. All 78 local selector round trips over 26 synthetic files matched the originals and benchmark sizes. The C reader also verified all 13 forced fast packets available on that set under address and undefined behaviour checks with leak detection disabled. Both readers passed the 16 MiB stress case. On seven fresh examples, fast saved 211 bytes overall against aligned selection and reduced search time by 83%. One file grew by 23 bytes. Keep the original search available. Mobile costs and performance on broader real data remain open.

**Previous experiment** — [dd11547](https://github.com/srgtcauliflour/CauliCore/commit/dd1154754cb8355fb8a2541f30b58a9da5aa5524) adds [DX3 block selection](RESULTS.md#dx3-block-selection) on the working branch. [Windows, macOS and Ubuntu passed](https://github.com/srgtcauliflour/CauliCore/actions/runs/51901217238). The [Node CLI](README.md#try-block-selection) verifies the chosen packet before writing. Keep both devices on the same checkout. DX3 uses no reference, external table or network. Whole-file fallback can choose DX2 presets unless disabled. The independent C test peer only reads DX3 and tests DX2 transforms. Production codecs and the lab still use FC1.

Run `npm test`, CTest with Node available, `node experiments/blocks.cjs` and optionally `node tests/dx3-limit.cjs build/dx2_planes`. Five of eight fresh files improved by 3,092 bytes in total over the whole-file selector. None of the eleven earlier examples improved. All 19 restored exactly. Both readers rejected 21 malformed packets and restored the 16 MiB stress case locally. GCC address and undefined behaviour checks passed with leak detection disabled. The extra CPU and process memory measurements favour keeping this opt-in. Mobile and real-world corpus performance remain unknown.

**Previous experiment** — [1b0ed9b](https://github.com/srgtcauliflour/CauliCore/commit/1b0ed9bd3c33ed5c1f75f14a69a2a66921d5443c) adds [DX2](RESULTS.md#dx2-binary-transforms-and-compact-presets) on the working branch. [Windows, macOS and Ubuntu passed](https://github.com/srgtcauliflour/CauliCore/actions/runs/51900553917). Use the [experimental CLI](README.md#try-the-experimental-binary-transforms) for offline trials. Production FC1, D1, the browser lab and the C ABI remain unchanged. No reference is used. A DX2 recipient needs the same experimental reader and any identified preset.

Run `npm test`, CTest with Node available, and `node experiments/evaluate.cjs`. Local Node 24 and GCC 14 passed 165 candidate round trips, 36 C↔JS transform trials and 8 native rejections, plus the existing FC1 suite. The C peer covers transform methods only. AddressSanitizer and UBSan passed with leak detection disabled because the local tracer blocks LeakSanitizer. The 14-file pilot is now development data. Four of eleven fresh examples benefited, all from byte-plane first differences. Seven retained FC1. The three compact presets added no savings on this set.

**Earlier pilot.** [Frozen vectors](tests/fc1.json) landed on the working branch at [d04af3e](https://github.com/srgtcauliflour/CauliCore/commit/d04af3eccc2c813e275a8d5bcffbb6164745484b). [Windows, macOS and Linux passed](https://github.com/srgtcauliflour/CauliCore/actions/runs/51899440142). The subsequent [D2 pilot](RESULTS.md#d2-preset-dictionary-pilot) saved 20 bytes across 14 synthetic files with fallback and required 2,433 installed bytes. D1 and production FC1 are unchanged. This was the baseline for DX2.

Run `npm test`, `node tests/interop.cjs build/caulicore` and `node experiments/d2.cjs`. Linux direct C builds and Node 24 passed locally, including 15 fixed packets, 30 rejection cases, 100 generated interop cases and 14 pilot round trips. [The vector runner](tests/vectors.cjs) derives failures from fixed packets, checks native output ceilings and verifies no output file on rejection. Null denotes absent reference and an empty hex string denotes a supplied empty file. Keep the checked-in code strings fixed across encoder changes. Historical binaries, physical mobile devices, native D2 and isolated per-codec memory remain untested.

| If you have… | Start with… |
|---|---|
| Five minutes | Run the quick check in §3. Read the mode table and the integration contract. |
| One development session | Run the frozen vectors and pilot. Reproduce the DX2 results and examine where record-width detection misses useful strides. |
| A new compression idea | Compare full output size, memory, decode time and exactness against the existing selector. Retain failures and neutral cases. |
| A failure from an older app | Capture the original capsule, decoder build, reference requirements and size limits. Decode the unchanged input before trying to regenerate it. |
| A request to change cameras, colours or frame handling | Work in [CauliGlyph](https://github.com/srgtcauliflour/CauliGlyph). Pass only bytes between projects. |

The roadmap below is engineering guidance. Proposed formats, future mode numbers, release dates, performance thresholds and licensing remain undecided.

## 2. Product intent and boundaries

### Decisions to preserve

- The sender and receiver can be completely disconnected. The core has no account, server, remote lookup, device pairing, LAN, Bluetooth, radio, background sync or second-device dependency. A written or printed message can be the entire channel. Build-time tool installation is separate from operating the codec offline.
- The result is **byte-for-byte identical**. An approximate picture, equivalent JSON document or playable re-encode fails the contract if a single source byte differs. Preserve binary data, unknown formats, embedded zeroes, whitespace and an empty file.
- The foundation belongs to multiple operating systems and applications. TransferMate is a separate consumer with its own development track. Keep file pickers, permissions, storage conventions, sharing and camera policy in the host.
- CauliCore decides how bytes can be reconstructed. CauliGlyph transports arbitrary bytes. Either can ship alone. Neither production library imports its sibling. The optional examples deliberately load both.
- Keep the binary capsule independent from its printable wrapper. Give a scanner or other byte-capable transport the binary capsule. Give a person the text representation when that is the useful channel.
- Reference-assisted results must state the prerequisite. Never silently use other local files or assume both devices have a matching cache.

### Why the prerequisite matters

For a fixed decoder there are fewer shorter strings than there are possible inputs of a given length. Some files must remain large or expand. A short code earns its size by representing patterns, drawing on preinstalled knowledge or using explicitly available receiver data. The digest checks a candidate. It cannot supply the missing source information.

Keep the ambitious goal. Ask where each reconstructed byte came from and account for the corresponding cost. For an unfamiliar photo or archive, measure the raw fallback honestly. For an extremely regular sequence, explain the generator. For a tiny repair code, state the local copy required.

### Project lineage

Foldcast 0.1 introduced FC1 and blind repair. CauliCast 0.2 combined the codec, D1, compression extensions and an optical experiment. The owner chose **CauliCore** and **CauliGlyph** as separate repositories. FC1, the `fc_` C names and the original header compatibility include survive intentionally. The package version and wire version are different. A product rename alone should never invalidate a saved code.

## 3. Establish a working baseline

Use a clean checkout and a fresh output directory. The commands below run from the repository root. The JavaScript path uses Node 20+ with built-in APIs. No npm install is needed.

~~~sh
git status --short
git log -1 --oneline
node --version
npm test
node tools/lab.cjs
mkdir core-check
node cli.cjs pack README.md core-check/readme.ccore
node cli.cjs restore core-check/readme.ccore core-check/readme.md
node cli.cjs pack README.md core-check/readme.txt --text
node cli.cjs restore core-check/readme.txt core-check/from-text.md
node -e "const fs=require('node:fs'),a=require('node:assert/strict');for(const p of ['readme.md','from-text.md'])a.deepEqual(fs.readFileSync('README.md'),fs.readFileSync('core-check/'+p))"
~~~

Open `dist/CauliCore.html` in a local browser that enables Web Crypto and compression streams. The generated file is self-contained. Change the template, UI or library and regenerate it. The automated lab test uses simulated controls. A real browser is still a separate test.

For the native path use CMake, a C11 compiler and zlib 1.2.9+ with headers. The reusable library itself uses C99.

~~~sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
node tests/interop.cjs build/caulicore
python3 tests/bench.py build/caulicore
python3 examples/one_to_many.py build/caulicore
~~~

Use a current CMake with CTest's `--test-dir` option, or run CTest inside the build directory. Python 3.9+ is only needed for the Python experiments. Multi-configuration builds may place the Windows executable at `build/Release/caulicore.exe`. The [workflow](.github/workflows/test.yml) shows the vcpkg triplet and actual test commands. On a Unix-like system a direct build also works with `cc -O2 -std=c11 src/*.c -lz -o caulicore`.

**CI snapshot.** The [verified handoff run](https://github.com/srgtcauliflour/CauliCore/actions/runs/51871511911) passed on Windows, Ubuntu and macOS using the reviewed implementation. The workflow builds per-platform artifacts with the CLI and lab. There is no implied package-registry release.

## 4. Where to work

| Location | Responsibility and first thing to inspect |
|---|---|
| [src/caulicore.h](src/caulicore.h) | C ABI, return codes, output ownership, `FC_MAX` and mode enumeration. [src/foldcast.h](src/foldcast.h) forwards legacy includes. |
| [src/caulicore.c](src/caulicore.c) | Framing, LZ-style recipe selection, replay, repair search, target verification, printable conversion and bounds. |
| [src/adaptive.c](src/adaptive.c) | D1 matching, zlib trials, byte differences and inverse transforms. Check both compression and decompression when adding a candidate. |
| [src/digest.c](src/digest.c) | One-shot target and reference SHA-256. Coordinate any future streaming work with the verification path. |
| [caulicore.js](caulicore.js) | Independent JS codec, browser global and CommonJS export. Includes the generated D1 array. Follow `encode → adaptive → pack` and `decode → restore`. |
| [tools/dictionary.py](tools/dictionary.py) | Regenerates [src/d1.h](src/d1.h) and the inline JS table. Running it rewrites both. Inspect the diff before committing. |
| [src/main.c](src/main.c), [cli.cjs](cli.cjs) | Native and Node file adapters, option parsing, input limits and exclusive file creation. |
| [web/template.html](web/template.html), [web/ui.js](web/ui.js), [tools/lab.cjs](tools/lab.cjs) | Offline lab and bundler. Keep the bundle safe for inline scripts, including dictionary tokens that contain closing tags. |
| [FC1.md](FC1.md), [FORMAT.md](FORMAT.md) | Read both. The first defines the envelope and modes 0–3. The second extends it with modes 4–7. |
| [tests](tests), [examples](examples), [RESULTS.md](RESULTS.md) | Regression cases, performance fixtures, one-to-many demonstration and optional optical bridge. |

## 5. Current reconstruction contract

Every FC1 object has a 40-byte header. Bytes 0–2 are ASCII `FC1`, byte 3 selects the decoder, bytes 4–7 give the little-endian target size, and bytes 8–39 contain the SHA-256 digest of the exact target. The enclosing channel supplies the capsule length. Reject unknown modes, incomplete bodies, impossible lengths and failed verification. Do not expose partial data as a reconstructed file.

| Mode | What is transmitted | Receiver requirements |
|---|---|---|
| 0 | Literal target bytes | FC1 reader. The overhead is 40 bytes. |
| 1 | Recipe containing literal spans, overlapping copies of earlier output or generated 32-bit arithmetic runs | Recipe reader with bounded cursor arithmetic |
| 2 | Digest of the reference and a recipe that can also copy absolute spans from that reference | Exact reference, checked before reconstruction |
| 3 | Two locator checksums and W bytes of parity | Compatible local copy with a single differing span. The sender needs only the target and W. |
| 4 | One zlib-wrapped DEFLATE stream | Inflated size must equal N |
| 5 | D1 byte tokens | Frozen D1 mapping |
| 6 | DEFLATE of D1 tokens | Inflate to at most 2N token bytes and expand to exactly N |
| 7 | Stride 1, 2 or 4 followed by DEFLATE of byte differences | Invert modulo 256 in forward order using previously reconstructed bytes |

The printable form is `FC1.` followed by unpadded Base64url of the **whole** capsule. A B-byte capsule costs `4 + ceil(8B/6)` characters. Converting binary to printable form increases the number of bytes for ASCII transport. Confirm the prefix before treating input as text. A binary capsule also begins with FC1.

**Selection logic.** The C entry point `fc_adaptive` and JS `encode` start with raw and recipe candidates, optionally consider an explicit reference, then try ordinary DEFLATE, differenced streams and optional D1 candidates. The shortest complete result tried wins. A tie keeps the earlier result. Automatic selection can omit a supplied reference when another candidate is smaller. A selected mode 2 still needs the exact base. The JS `stats.legacy` and `stats.plain` fields record byte lengths before the additional compression trials and before D1 respectively. A plain comparison with a supplied base can still use that base.

**Availability matters.** Native code can skip optional compression attempts under memory pressure. JS can skip compression trials when compression streams are unavailable. An incoming compressed mode requires its corresponding decoder. Two correct implementations can choose different valid encodings. Compare recovered bytes and mode requirements. Pin byte-for-byte wire examples only when the encoding is deterministic or the test supplies a fixed capsule.

**C integration.** Link `CauliCore::CauliCore`. Supply caller-owned immutable inputs, separate output variables and an explicit output ceiling to `fc_restore`. A non-null empty reference differs from no reference. Check the return code before accessing bytes. Release successful outputs with `fc_free`. Use `fc_pack` or native `--legacy` for old readers. The JavaScript equivalent is `pack`. Disabling D1 alone still permits newer compression modes.

**Host integration.** Use `await core.encode(bytes, {dictionary: true, stats})`, `await core.decode(capsule, optionalReference)`, `core.textCode(capsule)` and `core.parseCode(text)`. Use `await core.repair(bytes, width)` explicitly. Keep inputs stable until asynchronous calls finish. Supply binary bytes as Uint8Array or Node Buffer. Never pass a binary file through Unicode text decoding.

## 6. Blind repair and incremental information

Think of a recipient who has most of an update but lacks a small contiguous range. The sender may have no idea which range is missing. Parity groups target bytes by position modulo W. In a candidate gap of length W every column has one unknown. XOR away the known prefix and suffix to recover that candidate. Two rolling checksums screen possible positions cheaply. The full target digest decides success. The decoder caps repeated digest attempts to bound work.

- Width counts **target-side span**, including unchanged bytes between the first and last differences. Thirty-two scattered changes can require far more than 32 bytes of parity.
- For target size N and reference size M, the omitted reference span is `M − (N − W)`. A negative value is impossible. A contiguous insertion or replacement can change the file length. Width zero covers removal of a single contiguous reference span.
- The complete code is `48 + W` bytes. Width 32 gives 80 bytes or 111 printable characters regardless of target size within implementation limits. The reference carries the remaining information.
- [one_to_many.py](examples/one_to_many.py) generates a 1 MiB target, makes the code first, then creates three different local copies. One has overwritten bytes, one lacks bytes, one has 8 KiB extra. All three restore. A fourth with distant edits is rejected.
- For a doubling from W to 2W, the old parity equals the XOR of the new halves. Supplying the second half lets the receiver infer the first. The example verifies 32 additional parity bytes for a 64-byte gap. It assumes the correct association externally. **There is no released extension message format.** A usable format must count its own identifiers and headers.

When repair fails, surface a clear diagnosis where available. Offer a compatible reference, wider repair, known-base delta or standalone representation. Do not claim success from a plausible preview. Do not require a network feedback loop to obtain more information.

## 7. Integration and a reproducible checkpoint

The host selects bytes, asks Core for an FC1 capsule, passes that binary capsule to Glyph, transports images, reassembles the capsule in Glyph, then invokes Core with any required reference. The host is responsible for choosing the destination and preserving names or metadata separately. Existing CauliCast 0.2 images follow this same order.

With sibling checkouts run `node examples/with-glyph.cjs ../CauliGlyph`. A 5,200-byte random chunk repeated ten times gave 52,000 original bytes, a 5,249-byte capsule and three eight-colour frames received in reverse order. The example regenerates random data, so the length is an observation. The exact restored bytes are the assertion.

**Deterministic interop check.** Use five ASCII bytes `Cauli`, without quotes, BOM or newline. The current raw encoder gives 45 bytes and this exact text.

~~~text
FC1.RkMxAAUAAAC1BIwCUw9l47sZs3vn8YrMGddInZF5UJoPgHxCeGLkzUNhdWxp
~~~

| Boundary | Expected SHA-256, lowercase hex |
|---|---|
| Five source or restored bytes | `b5048c02530f65e3bb19b37be7f18acc19d7489d9179509a0f807c427862e4cd` |
| Binary capsule before or after Glyph | `fd3fdf2f3f42ec8e2e5045d0af6e8a60b183d231d05e833795d223363727fc7f` |

A mismatch before optical encoding points to source selection or representation. A changed capsule after transport points to the optical or host path. An unchanged capsule that fails restoration points to Core, a missing prerequisite or the receiver's limits.

## 8. Evidence, limits and misleading comparisons

The local handoff verification used Linux, GCC 14.2 and Node 24.24. The native suite passed 12,000 generated repairs, 1,200 legacy pack cases, negative checks and 20,000 malformed-input trials. The interop suite passed 100 bidirectional cases across all eight modes. The JS smoke tests, simulated lab, one-to-many script and sibling example passed. [bench.py](tests/bench.py) reproduced the checked-in results. These counts describe the covered cases. They do not establish exhaustive input safety or physical device performance.

| Example | Original | Without D1 | Automatic | Interpretation |
|---|---:|---:|---:|---|
| HTML sample | 215 | 208 | 79 | Familiar markup rewards D1. The sample contains several exact entries. |
| JSON sample | 165 | 173 | 129 | D1 pays back the envelope on this example. |
| C codec source | 9,801 | 3,503 | 3,373 | Incremental improvement after ordinary compression |
| Generated CSV | 973,820 | 201,231 | 201,231 | Ordinary DEFLATE wins. Legacy was 504,671 bytes. |
| 16-bit ramp | 1,048,576 | 59 | 59 | Very regular synthetic input fits a recipe. |
| Pseudorandom | 1,048,576 | 1,048,616 | 1,048,616 | Literal fallback with header |

- The native implementation caps target and reference individually at 256 MiB. JS caps them at 16 MiB. A valid native capsule can exceed the receiver's output limit even if its compressed representation is tiny. Check the intended receiver before promising portability.
- Both implementations process whole buffers. Multiple candidates, reference indices, D1 scratch space and printable copies can cost far more than the final output. A hard limit is not a memory guarantee. For mobile hosts, use a worker and a conservative budget.
- The optical CLI has its own frame cap. At the current eight-colour depth 2,048 frames carry 4,628,480 bytes of **capsule**. Other transports have different capacities. Do not encode those limits into the Core wire format.
- Data and reference identifiers are readable. A matching digest checks consistency with the received code. An attacker can supply a different code. Authentication and confidentiality remain separate host concerns. Never auto-execute content, auto-open reconstructed HTML or silently overwrite originals.
- Native Windows CLI paths currently use narrow strings. Cross-platform CI builds do not prove filenames outside the active code page work. The library operates on bytes and lets platform adapters own paths.

## 9. Proposed development programme

### A. Freeze compatibility and build a useful measurement set

1. Commit small, distributable fixtures for modes 0–7, printable wrapping, empty input and one failure per important invariant. Include target digest, required base, expected error class and maximum allowed output. Use a fixed valid compressed stream when testing readers.
2. Compare C→JS, JS→C, same-language and old-reader cases. Check missing bases, noncanonical integers, short and trailing bodies, incorrect target lengths, over-budget output, invalid dictionary escapes and truncated compressed streams. Test all 256 byte values, binary zeroes, Unicode bytes and CRLF preservation.
3. Split corpus by **source family** before learning anything. Keep versions of the same project on the same side of the split. Use permitted public or synthetic data. Include small text, code, structured logs, raw samples, media containers, already-compressed files and pseudorandom controls. Do not bundle user files.
4. Report original bytes, complete binary bytes, text length, selected mode, failures, peak memory, encode and decode latency, and CPU/platform details. Report total bytes and per-file distributions. Keep the installation size and optional references visible. For optical planning, map capsule length to frame count outside the codec.

**Exit evidence:** a fresh checkout can regenerate the report, every successful case matches exactly and both readers reject the malformed fixtures without exporting partial output.

### B. D2 universal reconstruction dictionary

D1 has 127 fixed ASCII entries occupying 1,218 bytes before packaging. Bytes 128–254 select a token and 255 escapes a high literal. There is no unallocated single-byte token in that scheme. Editing the table or reusing its escape changes old data.

- Prototype larger tables offline in an experimental encoder. Start with a compact general table and compare it with several domain tables. Try binary substrings as well as text. Rank entries by **net bytes saved** after token cost, overlapping matches and post-compression effects.
- Compare plain DEFLATE, current D1, candidate D2, and each useful preprocessor with and without secondary compression. Include the cost of identifying the table. Test both tiny standalone files and many-file workloads.
- Make generation deterministic. Record source permissions, corpus manifest, fixed splits, ordering, tie rules, table digest and size. An installed table is shared software. A private or optional table is explicit side information.
- Sketch a versioned identifier and failure path before choosing a permanent wire value. Never reinterpret modes 5 or 6. An unknown table should produce a clear unsupported-dictionary result without fetching anything. Provide a compatible standalone encoding at the sender.
- Calculate amortisation. If a new table costs D extra installed bytes and saves S complete bytes per relevant transfer on average, the simple break-even point is `ceil(D/S)` transfers when S is positive. Report how many transfers actually benefit.

**Exit evidence:** held-out gains after full overhead, frozen D1 vectors unchanged, independently reproducible tables, C and JS exact decodes, measured memory and a documented fallback. If the candidate loses, retain the measurements and keep it out of the default selector.

### C. Standalone reconstruction for unfamiliar data

Explore bounded recipes before expensive models. Useful candidates include repeated records with changing fields, integer series with occasional exceptions, reversible byte-plane rearrangement and deterministic predictors that transmit exact residuals. Compare block-wise selection with the current one-mode-per-object design. Count block tables and restart metadata. Reject transformations that normalise, discard or invent bytes.

For model-based prediction, first establish deterministic cross-platform inference, model identity, decoder availability, offline installation cost and lossless residual coding. A generated approximation cannot pass. No model is currently required. Avoid transmitting executable programs. Use a small declarative instruction set with explicit cost and output bounds.

### D. Better use of receiver knowledge

Investigate multi-region repair, progressive doubling and content-defined matching against user-selected references. Separate the sender-knows-base and receiver-only experiments. Measure manifests, indices, extra messages and the rate of rejected references. For progressive repair, design target binding, ordering, repeat handling and conflict rejection. For a local library, make scope and disclosure explicit and provide a path that needs no index. Keep prepared extension pieces usable over a one-way paper or screen channel.

### E. Scale and integration

Plan a bounded-memory reader and writer with incremental verification, staging, cancellation and failure cleanup. Measure whether the existing format can be streamed before proposing another one. Investigate how a new mode would coexist with old clients. Preserve source and ABI compatibility where practical. Exercise 32-bit arithmetic boundaries, native mobile wrappers, memory-constrained devices and filesystem errors. Do not raise size caps purely by changing constants.

## 10. Next maintainer checklist

- Read the latest code, both format documents, failing CI steps and any later decisions. Distinguish a queued runner from a failed assertion.
- Keep the next change reviewable. State which receiver information is assumed, which exact bytes cross the channel and which old reader can still decode them.
- Add positive and negative tests with each mode. Recheck both language directions, printable round trips and selection overhead. Rerun the sibling example when changing the byte interface.
- Keep [README](README.md), format descriptions, generated files, benchmarks and this handoff aligned with actual behaviour. Record the last verified commit, commands, results, hardware gaps and first unfinished experiment. Keep historical numbers labelled.
- There is no licence file in the reviewed tree. Confirm the owner's intended licence before making licensing claims or distributing third-party training material. The package is marked private for npm publication.
- **Suggested next change** — wire the [adapter](adapters/README.md) into a separate TransferMate development branch with default legacy sending, explicit receiver selection, scanner routing, protected staging and on-device tests. Keep CauliCore independent of the app.
