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
