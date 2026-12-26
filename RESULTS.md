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

## Selective reuse and byte differences

Run `node experiments/differential.cjs` to reproduce the [synthetic comparison](experiments/differential.cjs). The baseline includes every earlier choice through DX4. Selective adds new cuts and a choice of independent compression or exact copying at each proposed match. Differential adds compressed differences to the same search. Each column retains the best earlier complete packet on a tie or loss. No external reference file is used.

| Set | Files | DX4 baseline | Selective | Differential |
|---|---:|---:|---:|---:|
| DX2 evaluation | 11 | 26,050 | 26,050 | 26,050 |
| DX3 mixed | 8 | 196,420 | 196,420 | 196,403 |
| DX3 unaligned | 7 | 121,670 | 121,664 | 121,664 |
| DX4 repeats | 7 | 252,100 | 251,908 | 251,171 |
| Fresh examples | 7 | 361,972 | 361,970 | 348,751 |
| Total bytes | 40 | 958,212 | 958,012 | 944,039 |

Nine files improved and 31 kept the baseline. Selective planning saved 200 bytes. Differential records saved another 13,973. All 40 selected packets restored exactly. The Node reader handled 18 FC1, six DX2, seven DX3, four DX4 and five DX5 packets. The C test peer also verified all 16 selected DX3–DX5 packets. The earlier edited tile went from 21,204 to 20,375 bytes.

| Fresh synthetic case | Original | DX4 baseline | Selective | Differential |
|---|---:|---:|---:|---:|
| Counter and repeated table | 72,697 | 14,764 | 14,762 | 14,762 |
| Every 64th byte changed | 86,758 | 69,603 | 69,603 | 67,174 |
| Constant byte offset | 81,992 | 59,003 | 59,003 | 58,692 |
| Large revision | 174,756 | 113,304 | 113,304 | 102,825 |
| Sparse runs of edits | 64,582 | 36,130 | 36,130 | 36,130 |
| Unrelated bytes | 69,071 | 69,111 | 69,111 | 69,111 |
| Uniform data | 44,007 | 57 | 57 | 57 |

The fresh set improved by 3.65% over DX4. One large revision contributed 10,479 of the 13,221 bytes saved. Similarity alone does not guarantee a win. The sparse-run example retained FC1, and unrelated bytes still incurred the 40-byte header.

On Linux x64, AMD EPYC 9V45, Node 24.24.0 and bundled zlib 1.4-02826db, the 40 files took 4.52 s for the DX4 baseline plus 1.93 s for the additional search. The benchmark process peaked at 166,004 KiB including test buffers. These single-run timings exclude subsequent verification and file I/O. The test data was generated specifically to exercise the codec. Mobile costs and the benefit on typical archives are unknown.

A separate repository check concatenated four real source revisions in commit order (dd11547, 621cd2a, 6db37cd, 3c736d9), with no separators. The first input used only experiments/dx3.cjs. The second used experiments/dx3.cjs, experiments/planes.c and tests/dx3.cjs in that order within each revision. Both restored exactly. FC1 won both comparisons, with 21,111 bytes becoming 2,679 and 68,548 becoming 6,901. These two checks are outside the synthetic totals.

### How the sender chooses regions

[The sender](experiments/dx5.cjs) combines DX4 exact matches with approximate candidates. It indexes six-byte patterns relative to their first byte, sampling the source every 61 bytes to vary alignment with power-of-two records. Each 1 KiB destination window votes on distance to the earlier region. Three votes are required. Adjacent winning runs at the same distance can join. Endpoint refinement looks up to 256 bytes beyond the anchors and stops after twelve consecutive misses. The 262,144-slot index costs 1 MiB. Slots only propose matches. The sender computes every difference from the original bytes.

The planner compares paths through the proposed endpoints, earlier selected block boundaries and a 32 KiB grid. Edges include independent block trials to nearby cuts, longer jumps on the grid, earlier winning records and proposed copies or differences. Costs include six bytes per record. Two shortest-path calculations share these trials. One excludes differences to isolate their contribution. The best path is optimal only among the tested edges. A full DX4 fallback protects against missed matches.

### Private DX5 packet

DX5 retains the DX3 header and record sizes, changes the magic to ASCII DX5 and accepts DX4 exact copies. New method 6 has zero width. The body contains a three-byte little-endian absolute source offset followed by one zlib stream. The body must be shorter than the reconstructed block. The stream must consume all remaining payload bytes and inflate to exactly the block length, from 1,024 through 65,536 bytes.

For each position, the sender subtracts the source byte from the target modulo 256. The reader adds the difference to the corresponding earlier byte modulo 256. The complete source span must end at or before the write position. An earlier reconstructed block can supply the source. Both implementations verify the final length and digest before returning output.

Run `node tests/dx5.cjs build/dx2_planes --limit` after building the C test peer. The independent fixture chains a difference, a copy and a further difference. Tests include 20 malformed packets, a 16 MiB target, the last valid 1 KiB source and an overlap by one byte. Production FC1, D1 and the C ABI remain unchanged.

## Bounded DX5 search

[Run the comparison](experiments/budget.cjs) with `node experiments/budget.cjs`. Both modes share a DX4 result for each file. The experiment alternates which additional search runs first. The size columns count complete selected packets. A trial means one independent block passed to the DX3 method selector during the additional DX5 search. Each such trial can attempt several transforms.

| Synthetic set | Files | Full bytes | Bounded bytes | Full trials | Bounded trials |
|---|---:|---:|---:|---:|---:|
| DX2 evaluation | 11 | 26,050 | 26,050 | 10 | 0 |
| DX3 mixed | 8 | 196,403 | 196,420 | 897 | 30 |
| DX3 unaligned | 7 | 121,664 | 121,664 | 112 | 13 |
| DX4 repeats | 7 | 251,171 | 251,171 | 193 | 33 |
| DX5 edits | 7 | 348,751 | 348,751 | 225 | 43 |
| Cutoff tests | 7 | 293,040 | 293,044 | 58 | 32 |
| Additional examples | 6 | 270,761 | 270,761 | 58 | 29 |
| Total | 53 | 1,507,840 | 1,507,861 | 1,553 | 180 |

The 53 originals totalled 2,940,743 bytes and DX4 used 1,536,101 bytes. All selected packets restored exactly. Bounded search retained 28,240 of the 28,261 bytes saved by full search over DX4. Two examples lost ground, the unaligned mixture by 17 bytes and the periodic control by four. The separate C test peer also reconstructed the 27 bounded selections using DX3, DX4 or DX5.

A preliminary fixed 4 KiB filter missed useful short matches. The final filter keeps isolated short spans and only drops proposals shorter than 4 KiB when their count exceeds the greater of three and the input length divided by 16 KiB rounded up. The cutoff cases were used for tuning. The six additional cases include clusters of two, five and nine revisions, two more pairs and a blank control. These synthetic timings and ratios do not estimate typical personal files.

Bounded mode skips the additional search if DX4 already fits in one eighth of the input size. It skips duplicate independent blocks and paths whose minimum cost cannot improve either result. The sum of independent trial input lengths is capped at twice the original size plus 65,536 bytes per file. Over-budget edges can carry raw bytes to preserve a valid path. This cap excludes the baseline, matching, difference streams and internal transform work. No wire format changes are required.

The shared DX4 pass took 6.016 s. Additional full search took 2.284 s and bounded search took 0.924 s. Adding the common pass gives estimated encoding times of 8.30 s and 6.94 s, a 16.4% reduction. On the mixed set alone, the additional phase fell from 761 ms to 142 ms. These are single-run measurements on Linux x64, AMD EPYC 9V45, Node 24.24.0, bundled zlib 1.4-02826db, excluding verification and file I/O. Peak process RSS was 169,136 KiB for the combined comparison including fixtures.

## Reusing block trials

Run `node experiments/cache-bench.cjs` with Node 20 or later. Each policy runs in a separate process on the same 53 synthetic inputs used for the DX5 budget comparison. The harness compares packet SHA-256 values across policies and checks restored bytes against each input. One Linux x64 run on Node 24.24.0 gave these measurements.

| Search | Cache | Computations | Hits | DX4 baseline s | Total encode s | Process peak KiB | Packet bytes |
|---|---|---:|---:|---:|---:|---:|---:|
| Full | Off | 4912 | 0 | 6.048 | 8.375 | 162744 | 1507840 |
| Full | 1 MiB | 4491 | 421 | 5.196 | 6.744 | 172076 | 1507840 |
| Bounded | Off | 3539 | 0 | 5.988 | 6.938 | 162704 | 1507861 |
| Bounded | 1 MiB | 3253 | 286 | 5.649 | 6.144 | 157816 | 1507861 |

All 106 comparisons matched. The maximum cache charge was 535,009 bytes for full and 465,598 for bounded. Neither run evicted an entry on this corpus. Unit tests exercise eviction. The full run used about 9 MiB more peak RSS. RSS includes runtime allocations, fixtures and decoding. Timing excludes verification and is a single observation per policy. Neither metric predicts phone performance.

## Already compressed files and TransferMate

The [comparison program](examples/transfermate.c) links the two portable C libraries on Linux. It encodes and verifies both FC1 policies five times, checks that TransferMate rejects FC1 text, then round-trips the original and a binary FC1 packet through TM2. Only a separate CauliCore call reconstructs the original from the latter. The Node check also decodes the native packets and tries DX5. Run from the CauliCore root with [TransferMate ce89a3b](https://github.com/srgtcauliflour/TransferMate/tree/ce89a3b59df21a8c38f74dd497f6e0e2e8ced69a) alongside it. Use disposable generated fixtures. The generator replaces its own named files under build/media.

```sh
mkdir -p build
cc -O2 -Isrc src/main.c src/caulicore.c src/digest.c src/adaptive.c -lz -o build/caulicore
python3 experiments/media.py
node experiments/media.cjs
cc -O2 -Isrc -I../TransferMate/Codec examples/transfermate.c \
  src/caulicore.c src/digest.c src/adaptive.c ../TransferMate/Codec/TMCodec.c \
  -lz -lcrypto -o build/tm-compare
build/tm-compare build/media/*
```

Synthetic fixtures from FFmpeg 7.1.6 with libx264 and Python zipfile. Encoder versions can change results. First four numeric columns are bytes. Last three are text characters. FC1 text uses full selection and omits the name. TM2 includes the original filename or `payload.ccore` for the wrapped test. The latter loses original naming information.

| Input | Original | FC1 | Quick | DX5 best | FC1 text | TM2 | TM2 wrapping FC1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| bundle.zip | 519893 | 519775 | 519775 | 519775 | 693038 | 649909 | 649766 |
| chart.jpg | 38085 | 38113 | 38113 | 38113 | 50822 | 47648 | 47688 |
| chart.png | 279467 | 279442 | 279442 | 279442 | 372594 | 349376 | 349349 |
| clip.mp4 | 202375 | 201974 | 201974 | 201921 | 269303 | 252461 | 252514 |
| duplicate.zip | 559328 | 279654 | 279654 | 279654 | 372876 | 699207 | 349614 |
| note.html | 111 | 60 | 139 | 60 | 84 | 163 | 119 |
| ramp.bin | 131072 | 57 | 57 | 57 | 80 | 1091 | 116 |

Quick and full emitted identical packets on all five compressed fixtures. Summed mean encode CPU time fell from 205.4 to 39.0 ms in one run. The HTML control shows why full stays the default. DX5 improved the MP4 by 53 bytes using DX3. The duplicate ZIP contains two copies of the same compressed image. The ramp repeats a 256-byte sequence. These are deliberate positive controls. Ordinary files saw little gain, and the JPEG packet grew by 28 bytes. No file was transcoded during packing. Apple LZMA, app UI, camera reliability and physical device memory use remain untested.
