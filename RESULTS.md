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

## DX3 block selection

[The experiment](experiments/dx3.cjs) compares the smallest complete whole-file packet from the DX2 selector (including FC1) with a packet containing independent blocks. Each trial counts the header, every block record and the compressed stream framing. Ties retain the whole-file result. No references or installation of new dictionaries are needed.

Run `node experiments/blocks.cjs` for [synthetic inputs](experiments/blocks.cjs), digests, per-file results, forced block layouts and timings. The previous eleven examples all retained their whole-file packets (26,050 bytes total versus 26,229 with forced blocks). The eight new examples include five mixtures and three controls. All 19 restored exactly with both forced blocks and automatic selection.

| Fresh synthetic data | Original | Whole file | Forced blocks | Selected | Saved vs whole |
|---|---:|---:|---:|---:|---:|
| Aligned samples and noise | 24,576 | 8,433 | 8,365 | 8,365 | 68 |
| Unaligned samples, log and noise | 19,301 | 5,920 | 5,900 | 5,900 | 20 |
| Log, compressed bytes and samples | 59,703 | 34,717 | 33,712 | 33,712 | 1,005 |
| Changing record widths | 49,152 | 321 | 308 | 308 | 13 |
| Long mixed file | 218,853 | 78,399 | 76,413 | 76,413 | 1,986 |
| Uniform log | 21,377 | 1,678 | 1,683 | 1,678 | 0 |
| Pseudorandom | 65,539 | 65,579 | 65,591 | 65,579 | 0 |
| Repeated noise | 48,376 | 6,096 | 6,533 | 6,096 | 0 |
| Total | 506,877 | 201,143 | 198,505 | 198,051 | 3,092 |

The 1.54% reduction on the fresh set is workload-specific. Two examples account for 2,991 of the 3,092 bytes saved. Plain production FC1 totalled 203,267 bytes. Repeated noise illustrates the cost of losing history across boundaries.

Two Linux x64 runs on an AMD EPYC 9V45 with Node 24.24.0 reproduced all block layouts. Whole-file encoding on the fresh set took 123–141 ms. Additional block search took 518–529 ms, excluding subsequent verification. The first benchmark process peaked at 154,796 KiB including both sets and test overhead. These are local measurements.

### Reproduce the boundary check

Use the same C test peer as DX2. The second command below is an optional slow test for the 16 MiB limit.

~~~sh
node tests/dx3.cjs build/dx2_planes
node tests/dx3-limit.cjs build/dx2_planes
~~~

With alternating 64 KiB regions of generated samples and noise, the C and JS readers restored all 16,777,216 bytes from 256 blocks. Whole-file encoding won by 18,786 bytes (8,395,846 versus 8,414,632). On one run, whole-file encoding took 5.09 s and block search added 6.83 s. Node process peak RSS was 280,876 KiB including test buffers. The encoder rejected an input one byte over the cap. Whole buffers remain a constraint for mobile use.

### Private DX3 layout

A 40-byte header holds ASCII DX3, one reserved zero byte, a little-endian uint32 target length (1 through 16 MiB in bytes), and the SHA-256 digest of the target. Empty files use FC1. Records follow until the packet ends. Each record precedes its payload and contains a one-byte method, one-byte width, little-endian uint16 original length minus one and little-endian uint16 payload length minus one. Both lengths therefore cover 1 through 65,536. Only the last record may restore fewer than 1,024 bytes.

Method 0 carries exactly the raw bytes. Method 4 carries a single zlib stream of the original bytes. Both require zero width. Methods 1–3 use the DX2 plane transforms with a width from 1 to 64 smaller than the block length. History restarts at zero in each block. Compressed bodies must be shorter than the original block, consume their entire stream and inflate to exactly the declared length. Both readers check the complete length and final digest before returning bytes.

The encoder compares each 64 KiB region with its recursively halved alternatives, including six bytes per record. It keeps the larger span on equal cost. The smallest search spans are 1 KiB for inputs up to 64 KiB, 4 KiB through 2 MiB, then 16 KiB. A partial last span is allowed. Files up to 1 KiB skip the search. This search considers aligned cuts only. Record boundaries are explicit so the decoder never repeats the search.

## Content-aware DX3 search

Run `node experiments/search.cjs` for the [comparison](experiments/search.cjs). The original aligned search is still the default. Every size includes the complete packet with whole-file fallback. Best takes the smaller result per file. The previous two sets were available during development. The last seven synthetic files introduce different record layouts, unaligned transitions, short bursts and controls.

| Set | Input bytes | Whole file | Aligned | Fast | Best | Fast gained | Fast missed |
|---|---:|---:|---:|---:|---:|---:|---:|
| DX2 evaluation, 11 files | 61,859 | 26,050 | 26,050 | 26,050 | 26,050 | 0 | 0 |
| DX3 mixed set, 8 files | 506,877 | 201,143 | 198,051 | 197,014 | 197,005 | 1,046 | 9 |
| Fresh set, 7 files | 349,609 | 128,791 | 122,617 | 122,406 | 122,383 | 234 | 23 |

Gained and missed sum the positive and negative changes separately against aligned search. All 26 files restored exactly. On the fresh set, fast saved 80 bytes on telemetry, 44 on the log and compressed stream, and 110 across regions. It lost 23 bytes on a raster with an index. The other three matched. The six individual repository files src/main.c, src/caulicore.c, src/adaptive.c, caulicore.js, web/ui.js and FC1.md also round-tripped in a separate local check. All three options retained FC1 on all six.

### Search cost

Linux x64, AMD EPYC 9V45, Node 24.24.0 and bundled zlib 1.4-02826db. Each column sums per-file medians across three rounds with rotated ordering. The whole-file pass runs once for every strategy. Search columns only measure additional work. Verification, decoding and file I/O are excluded. The process peaked at 157,920 KiB including fixtures and comparison buffers.

| Set | Whole file (ms) | Aligned search (ms) | Fast search (ms) | Aligned CPU (ms) | Fast CPU (ms) |
|---|---:|---:|---:|---:|---:|
| DX2 evaluation | 50.5 | 77.8 | 9.1 | 92.1 | 13.1 |
| DX3 mixed | 129.5 | 510.8 | 79.5 | 584.2 | 79.8 |
| Fresh | 131.6 | 414.6 | 72.4 | 445.0 | 82.9 |

Fast mode reduced search time by about 83% on the fresh set. Including the common whole-file pass gives an estimated 546 ms versus 204 ms of encoding work. Wall times vary with runtime and hardware.

For the optional 16 MiB check, run `node tests/dx3-limit.cjs build/dx2_planes aligned` and repeat with `fast`. Both searches produced 256 blocks totalling 8,414,632 bytes. The whole-file packet won at 8,395,846. C and JS restored the forced block packets exactly. In separate local runs the search took 6.89 s aligned and 3.36 s fast. Peak process RSS including test buffers was 296,932 and 257,644 KiB respectively. These are single observations.

### How the encoder chooses cuts

The [boundary detector](experiments/boundaries.cjs) compares adjacent 512-byte windows every 256 bytes inside each 64 KiB region. It compares 64-bin histograms of literal bytes and differences at lags 1, 2, 3, 4, 8, 12 and 16. A total variation distance above 0.5 triggers refinement. Each observation votes for the side on which its bin was more frequent. The highest-scoring prefix estimates the cut. Cuts within eight bytes of a 256-byte boundary snap to it.

The strongest eight cuts at least 1 KiB apart and at least 1 KiB from either edge survive. A single region with no detected changes skips the fast block candidate. Short or gradual transitions can be missed, and a periodic signal can trigger extra cuts. The decoder uses the existing DX3 records. No new wire method or table is required.

## Merging and distant repeats

Run `node experiments/reuse.cjs` for the [comparison](experiments/reuse.cjs). All columns count complete binary packets. The baseline is DX3 `--best`, which includes whole-file FC1 and DX2. Merge savings are measured first, then reuse savings relative to the smaller of baseline and merge. Losing candidate sizes stay in the JSON. There is no external reference.

| Synthetic set | Files | Baseline bytes | Selected bytes | Merge saved | Reuse saved |
|---|---:|---:|---:|---:|---:|
| DX2 evaluation | 11 | 26,050 | 26,050 | 0 | 0 |
| DX3 mixed | 8 | 197,005 | 196,420 | 0 | 585 |
| DX3 unaligned | 7 | 122,383 | 121,670 | 713 | 0 |
| Fresh repeats and controls | 7 | 297,076 | 252,100 | 0 | 44,976 |
| Total | 33 | 642,514 | 596,240 | 713 | 45,561 |

All 33 selected packets restored exactly. Fifteen used FC1, six DX2, eight DX3 and four DX4. The independent C test reader also verified all twelve DX3 and DX4 selections. Merging reduced the indexed raster from 4,584 to 4,495 bytes, the log and stream from 24,624 to 24,370 and the cross-region example from 23,222 to 22,852. Short bursts stayed at 8,047 bytes.

| Fresh example | Original | DX3 best | Forced reuse | Selected |
|---|---:|---:|---:|---:|
| Shifted tile with structured data between copies | 101,234 | 41,166 | 21,344 | 21,344 |
| Edited second copy | 94,034 | 39,558 | 21,204 | 21,204 |
| Repeated 68,231-byte span | 211,942 | 75,521 | 68,721 | 68,721 |
| Repeated literal around noise | 113,119 | 93,339 | 93,349 | 93,339 |
| Short motif | 32,107 | 380 | 460 | 380 |
| Pseudorandom | 47,017 | 47,057 | No match | 47,057 |
| Constant | 45,237 | 55 | 117 | 55 |

The fresh 15.1% reduction came from three deliberately repetitive files. The other four kept their existing packets. Noise still paid the 40-byte FC1 header. The set tests specific patterns and cannot predict general compression ratios.

On Linux x64, AMD EPYC 9V45, Node 24.24.0, bundled zlib 1.4-02826db, the fresh set took 811 ms for the baseline, 173 ms for merging and 111 ms for reuse. Total encoding work was about 1.10 s, excluding verification and file I/O. All four sets together took about 2.56 s for baseline and 1.09 s extra. The benchmark process peaked at 151,812 KiB including test buffers. These single-run measurements vary with the machine.

### Encoder and private DX4 layout

[The sender](experiments/dx4.cjs) starts from the content-aware cuts within each region of at most 64 KiB. Dynamic programming compares contiguous groups by actual compressed size plus six bytes per record. Earlier starts win ties. Merged blocks use existing DX3 methods. This optimises only the proposed cuts.

The reuse pass indexes one anchor every 256 bytes in 131,072 slots (512 KiB). It keeps the first position per slot, probes potential destinations byte by byte and extends hits backwards by up to 255 bytes and forwards through matching bytes. Every copied byte must match. A linear comparison budget bounds extension work. Collisions, greedy choices and the 1 KiB threshold can miss savings. The sender compares the complete reuse packet against both earlier choices and keeps the earlier result on a tie.

DX4 changes the three-byte magic to ASCII DX4 and adds method 5 to the [DX3 layout](#private-dx3-layout). The width must be zero. The payload is exactly three bytes encoding an unsigned little-endian absolute source offset into the reconstructed file. Each copy costs nine bytes including its record. The restored length is 1,024 through 65,536 bytes. The entire source must end at or before the current output position. No forward or overlapping copies are allowed. Earlier reconstructed copies may themselves be sources. The file length and digest must match before bytes are released.

Run `node tests/dx4.cjs build/dx2_planes` for C and JS, then `node tests/dx4-limit.cjs build/dx2_planes` for the optional 16 MiB check. Both readers accepted the last possible source for a 1 KiB copy and rejected moving it one byte forward. The C peer is a test decoder for DX4. No production format or size cap changed.
