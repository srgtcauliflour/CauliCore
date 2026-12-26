| Fixture | Original | Legacy | No D1 | Auto | Selected |
|---|---:|---:|---:|---:|---|
| HTML | 215 | 255 | 208 | 79 | D1 |
| JSON | 165 | 202 | 173 | 129 | D1 |
| src/main.c | 3664 | 2652 | 1448 | 1398 | D1+deflate |
| caulicore.js | 11063 | 8674 | 4553 | 4275 | D1+deflate |
| src/caulicore.c | 9801 | 6595 | 3503 | 3373 | D1+deflate |
| FC1.md | 5506 | 4992 | 2723 | 2661 | D1+deflate |
| CSV | 973820 | 504671 | 201231 | 201231 | deflate |
| 16-bit ramp | 1048576 | 59 | 59 | 59 | recipe |
| Pseudorandom | 1048576 | 1048616 | 1048616 | 1048616 | raw |
| Compressed noise | 32016 | 32056 | 32056 | 32056 | raw |

## D2 preset dictionary pilot

Run `node experiments/d2.cjs` from the root for JSON with each input digest, mode, complete size, equivalent printable length, timings, failures, process peak RSS and platform. Run `npm test` for correctness without timing assertions. No reference files are used.

[The corpus](experiments/corpus.cjs) contains only purpose-written synthetic data. Seven training families and ten evaluation families are assigned before dictionary construction. All revisions of a family stay together. The runner rejects shared families and identical files across splits. Sizes weight each file once, including multiple log lengths. The tiny GIF exercises an already-compressed container. Noise and the square wave are controls. This pilot cannot predict savings on a personal library.

[The experimental encoder](experiments/d2.cjs) concatenates training bytes in ASCII family order, then revision order, without separators. The 2,433-byte preset has SHA-256 `826a95f1fc51dc301eb94ac31a38deb151ca247879b49e3db5ab0f5b05de4feb`. It seeds zlib directly. The private test packet contains ASCII DX1z, a four-byte little-endian original size, the 32-byte target digest, the first eight dictionary digest bytes and one zlib stream including its preset identifier. The reader rejects unknown identifiers locally. The sender can always send the existing FC1 result. Keep these packets inside the experiment. No public mode is assigned.

### Local results

Linux x64, AMD EPYC 9V45, Node 24.24.0, bundled zlib 1.4-02826db. All 14 files restored exactly through both paths. The first process peaked at 58,896 KiB including the runtime and both codecs. Single-pass wall times include runtime overhead and vary. Compare sizes on the same runtime. Printable counts apply the FC1 four-character prefix cost for comparison only.

| Strategy | Complete bytes over 14 files |
|---|---:|
| Originals | 31,617 |
| DEFLATE plus 40-byte envelope | 19,030 |
| FC1 selector without D1 | 18,667 |
| Current FC1 selector | 18,471 |
| Forced D2 | 18,936 |
| Smaller of D2 and FC1, ties to FC1 | 18,451 |

D2 saved 2 bytes on the eight-record door log and 18 on the square wave. It lost on the other 12. Always using D2 would cost 465 extra bytes. With fallback, installing the raw table once costs 2,413 bytes more than it saves on this batch. At the observed mix the estimated break-even is ceil(2,433 × 14 / 20) = 1,704 transfers, excluding extra decoder code. Keep the existing selector. Future runs should compare specialised tables against a fresh evaluation set before making a deployment decision.

## DX2 binary transforms and compact presets

[Run the comparison](experiments/evaluate.cjs) with `node experiments/evaluate.cjs`. The 14 previous pilot examples now serve as development data. Eleven additional synthetic files from nine families form the evaluation set. The runner checks names and content digests for overlap between training, development and evaluation. Each row records all attempted sizes, including failures to improve, selected size, equivalent printable cost and timings. Transform trials and final selections must restore exactly. Failed rows are listed separately and cause a nonzero exit.

| Split | Input bytes | FC1 | FC1 + presets | FC1 + transforms | All choices |
|---|---:|---:|---:|---:|---:|
| Development | 31,617 | 18,471 | 18,451 | 17,966 | 17,948 |
| Evaluation | 61,859 | 50,751 | 50,751 | 26,050 | 26,050 |

Four files account for all 24,701 bytes saved on evaluation. The raw gradient alone accounts for 16,514 bytes. The 48.7% aggregate reduction relative to FC1 is specific to this mix. It says little about a collection of compressed photos or archives.

| Evaluation file | Original | FC1 | Selected | Winning byte stride |
|---|---:|---:|---:|---|
| 29 buoy measurements | 348 | 323 | 118 | 12 |
| 1,024 buoy measurements | 12,288 | 8,746 | 831 | 12 |
| Synthetic RGB gradient | 18,432 | 16,654 | 140 | 3 |
| Motor sample with partial final record | 4,001 | 156 | 89 | 2 |
| Two JSON logs, HTML, JS, postcard, compressed bytes and noise | 26,790 | 24,872 | 24,872 | FC1 retained |

All four wins used first differences. Each transform groups corresponding bytes across records, keeping the final partial record. Within each group, the encoder tries unchanged values, first differences and second differences modulo 256 with zero history. It compares widths 2, 4 and 8 plus the best lag from 1 through 64 by exact byte matches over up to 1,024 sampled positions. Equal scores favour smaller lags. This bounded search can miss a useful width.

The event, web and PCM dictionaries occupy 130, 236 and 44 raw bytes. The code selects two representative log lines, two short web sources and one WAV header from training. Combined installation adds 410 bytes before code and packaging. The dictionaries save 18 bytes beyond the transforms on development, implying 319 transfers to break even at that mix. They had no incremental value on evaluation.

Linux x64, AMD EPYC 9V45, Node 24.24.0, zlib 1.4-02826db. Two runs reproduced every candidate size. On the eleven evaluation files, FC1 encoding took 27–36 ms in total and the additional candidate search took 19–23 ms. The latter excludes verification time. The first process peaked at 87,808 KiB across both sets. Timings include runtime effects. No mobile, isolated memory or production throughput claim follows from this test.

### Private experiment format

The [Node prototype](experiments/dx2.cjs) writes the smaller of standalone FC1 and the experimental packets, keeping the first candidate on ties. Each experimental packet starts with ASCII DX2, one method byte, a little-endian uint32 original length and a 32-byte SHA-256 target digest. Method 0 adds eight dictionary digest bytes and one zlib preset stream. Methods 1, 2 and 3 add a one-byte width and one zlib stream carrying unchanged, first-difference or second-difference planes respectively. The receiver validates the framing, size, exact stream consumption and target digest. Printable lengths are estimates only. The experimental CLI uses binary packets.

The [C test peer](experiments/planes.c) independently encodes and decodes methods 1–3. CTest runs [bidirectional trials](tests/planes.cjs) when Node is present. For a direct build run the following from the repository root.

~~~sh
cc -O2 -std=c11 -Isrc experiments/planes.c src/digest.c -lz -o dx2_planes
node tests/planes.cjs ./dx2_planes
~~~
