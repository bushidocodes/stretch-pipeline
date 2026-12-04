# IBM 7030 Stretch — notes for this model

This page is the source list for the console. Dates, word sizes, and times below are the published ones. Where the model simplifies, it says so. Nothing here is a quotation unless the words are in the cited text.

## The machine

Stretch is the IBM 7030. IBM proposed it to Los Alamos in 1955 as a binary computer of “speed at least 100 times greater than that of existing machines,” against a goal the project treated as 100 times the IBM 704. The first machine, X-1, was installed at Los Alamos Scientific Laboratory in April 1961. It was the fastest computer in the world until 1964, and nine were built.

- Mark Smotherman, [Organization Sketch of IBM Stretch](https://mark.people.clemson.edu/stretch.html), summarizes the contract language, the delivery, and the customer list, and points at Charles J. Bashe, Lyle R. Johnson, John H. Palmer, and Emerson W. Pugh, *IBM’s Early Computers* (MIT Press, 1986).
- The same authors’ earlier paper, “The Architecture of IBM’s Early Computers,” *IBM Journal of Research and Development* 25, no. 5 (September 1981), states the hundred-times-a-704 goal and names instruction lookahead and memory interleaving as the new organization. A scan is widely mirrored; one copy is [this PDF](https://www.ece.ucdavis.edu/~vojin/CLASSES/EEC272/S2005/Papers/IBM-Architecture-Bashe_sep81.pdf).
- IBM’s own history page: [The IBM 7030, aka Stretch](https://www.ibm.com/history/stretch).

## Word, clock, memory

| What | Figure | Where it is published |
| --- | --- | --- |
| Data word | 64 bits, plus 8 bits of checking | Erich Bloch, “The Engineering Design of the Stretch Computer,” *Proceedings of the Eastern Joint Computer Conference*, December 1959, pp. 48–58. [DOI](https://doi.org/10.1145/1460299.1460304) |
| Core cycle | 2.1 microseconds | Werner Buchholz, ed., *Planning a Computer System: Project Stretch* (McGraw-Hill, 1962). [Computer History Museum scan](https://archive.computerhistory.org/resources/text/IBM/Stretch/pdfs/Buchholz_102636426.pdf). Smotherman quotes the same 2.1 µs figure for the 96K words that were delivered. |
| Interleave | First 64K words, 4-way. Next 32K, 2-way. | Smotherman, citing Buchholz. |
| Index and lookahead clock | 300 ns. Arithmetic clocks ran as slow as 600 ns. Early hopes had been 100 ns. | Smotherman. |
| Memory versus logic | A 300 ns logic cycle makes the 2 µs-class memory about seven times slower. | James H. Pomerene, “Historical perspectives on computers: components,” *AFIPS FJCC* 1972, as quoted by Smotherman. 2.1 µs / 300 ns is exactly 7, which is the memory latency this model uses. |

Bloch’s 1959 paper still describes 2-microsecond memories and an access time of about 1.6 microseconds. The 2.1 microsecond figure is the one Buchholz gives for the machine as built. This model uses 2.1.

## Lookahead

Instructions moved through an indexing and instruction unit, then a lookahead of four levels, then an arithmetic unit. The instruction unit fetched, predecoded, computed effective addresses, started operand fetches, and executed indexing instructions itself, including index branches. Arithmetic instructions waited in lookahead until they were the oldest and their operand had arrived. An interlock kept the four levels in order: a younger instruction did not start just because its data was ready.

Smotherman’s summary, drawn from R. T. Blosk and from the 1960 performance notes: up to six instructions could be in flight in the indexing unit, and up to five in lookahead plus the parallel arithmetic unit.

Bloch, EJCC 1959, on the levels:

> An interlocked counter mechanism in the lookahead keeps its four levels in step, preventing out-of-sequence execution of instructions, even if all information for a succeeding one is available, before the previous instruction has been started.

The same paper says the arithmetic units are slaves of lookahead: they receive the operand, the opcode, and the start signal, and they report completion back.

Floating-point times used here are the ones Smotherman gives for the parallel arithmetic unit: one floating add every 1.5 microseconds, one floating multiply every 2.7 microseconds. At a 300 ns clock those are 5 clocks and 9 clocks.

Cocke and Kolsky’s timing simulator, programmed for a 704 in 1957, stepped at 0.1 microsecond. Bashe et al. tell that story; Smotherman quotes it. This model steps at the 300 ns clock instead, because that is the clock the machine actually ran.

## Branches

On the first two machines, X-1 and K-1, a conditional branch that depended on the arithmetic indicators was predicted **not taken**. The instruction unit kept fetching and preparing the fall-through path. If the branch was taken, lookahead rolled back. Old index-register values had been saved in the lookahead levels for that purpose. Bloch’s paper states the rule and the repair:

> In the case of conditional branches, it makes the assumption that the branch will not be successful.

> …when it is recognized that the branch was successful, all modifications of addressable registers made by the instruction unit in the meantime must be restored. Look-ahead in this case acts as a recovery memory for this information.

Buchholz’s index names that rollback “housecleaning mode” for the look-ahead (pp. 246–247). Smotherman uses the same name for the roll-back that made arithmetic exceptions and interrupts precise, “just as in the case of a mispredicted branch.” The stamp on the console is that word.

Index branches were different. They were executed in the instruction unit, on known index values, so they did not have to be guessed. Later machines changed the arithmetic-branch guess. Static “guess bits” in the branch itself had been considered and rejected (Cocke and Kolsky, 1959, via Smotherman).

Pomerene, again via Smotherman, on why this mattered:

> Unfortunately the critical importance of the branch instruction was not fully recognized. At a branch the program may take one of two paths and if the lookahead had gone down the wrong path considerable unwinding was necessary.

Ralph Meagher’s 1961 measurements, as Smotherman reports them: against a 7090, Stretch floating-point arithmetic was about ten times faster and stores were about the same speed, but a taken — therefore mispredicted — arithmetic branch was about five times slower. A taken branch-on-bit could take up to nearly ten times a floating multiply and fifteen times a floating add.

## What went wrong

The goal stayed “100 times a 704” long after the engineers knew the circuits and the memory would not support it. In 1960 the product price was set at $13.5 million, on an estimate of about eight times a 7090, and the 7090 was itself figured at about eight times a 704. Benchmarks in 1961 came in far below that. IBM’s history page says the delivered machine was 30 to 40 times the 704. An Adams Associates appraisal of 31 May 1961, quoted by Smotherman, put many of the intended problems at about 35 to one, some arithmetic problems near 50, and some logical problems near five.

In May 1961 Thomas J. Watson Jr. announced that 7030s still being negotiated would be cut to $7.78 million and that the product was withdrawn from further sale. Smotherman gives $7.78 million; IBM’s history page rounds the reduced price to $7.8 million. The development cost was IBM’s, not the customer’s, and IBM lost money on the machines it did sell.

The shortfall was not only branches. Clocks had slipped, the memory was slower than the early charts, stores tied up the pipe, and the precise-interrupt design was blamed as well. Branches are the part this console shows, because they are the part you can watch: a full pipe, a wrong guess, and then housecleaning.

Stretch’s ideas did not disappear. The 8-bit byte, generalized interrupts, memory protection, and the lookahead style of an instruction unit feeding an execution unit all went on into System/360 and, later, into machines that could speculate again. Smotherman’s table lines Stretch up against the System/360 Model 91 (which prefetched a branch target but did not execute speculatively), the 3090 (which did), and the zSeries machines.

## The 7090-style button

The IBM 7090 is not a 7030 with the lookahead removed, and this program is not 7090 machine language. The button is a timing comparison. It runs the same toy instructions with no overlap, using times from the *7090 Data Processing System* general information manual, form D22-6508-2, August 1960 ([Bitsavers PDF](https://bitsavers.org/pdf/ibm/7090/D22-6508-2_709_7090_General_Information_Manual_Aug1960.pdf)):

- 36-bit word. Basic cycle 2.18 microseconds. One storage reference per cycle. An instruction starts with an I-cycle; a storage reference uses another cycle.
- Fixed-point add or subtract, and logical operations: 4.4 microseconds.
- Floating add or subtract: 14.0 microseconds.
- Floating multiply: 24.0 microseconds.

The 7090’s core storage, the 7302, came out of the Stretch technology work. The manual’s 2.18 microsecond cycle is the number used here. Loads, stores, index operations, and branches in the model are charged the 4.4 microsecond fixed-point figure. That is a simplification: the manual prints 4.4 for add and for logical operations, and describes a load-class reference as two cycles (2 × 2.18 = 4.36). The two numbers are the same story at the resolution of this console.

The 7090 does not guess. It never fetches the wrong path, and it never has two instructions in flight. On a floating-point stream that is why it loses. On a string of taken arithmetic branches the Stretch advantage shrinks, which is the historical complaint in miniature. The microseconds the console prints are this model’s, not Meagher’s measurements.

## What the model leaves out

- One instruction per 64-bit word. Real instructions were 32 or 64 bits, and a two-word buffer could hold four halfword instructions. Bloch’s paper says halfword instructions out of the two-way instruction memories arrived at about one every 0.5 microseconds. This model’s instruction fetches are slower than that, because each instruction takes a whole word. Overlap is the thing on screen, not peak instruction rate.
- The instruction set is a handful of stand-ins. Bloch counted 765 instruction types. There is no variable-field arithmetic, no interrupts, and no store forwarding through the lookahead address register. A second store waits, which matches the one address register the first machines had.
- A load occupies the arithmetic unit for one 300 ns clock after the word arrives. That transfer is not a published operation time. The 1.5 and 2.7 microsecond figures are used only for floating add and multiply.
- Effective addresses are `address + index`. The 7090’s index registers were subtractive. The 7090 button does not claim to execute 7090 opcodes.
- Housecleaning costs whatever the structural model costs: the discarded instructions, the busy memory banks, and the empty pipe. There is no extra invented penalty. Meagher’s “up to ten multiplies” is the measurement on the real machine, and it is larger than what this console charges.
- Values are small integers standing in for normalized floating-point results. Only the timings are the published ones.

## Sources

- Erich Bloch, “The Engineering Design of the Stretch Computer,” *Proc. EJCC*, December 1959, pp. 48–58. https://doi.org/10.1145/1460299.1460304
- Werner Buchholz, ed., *Planning a Computer System: Project Stretch*, McGraw-Hill, 1962. https://archive.computerhistory.org/resources/text/IBM/Stretch/pdfs/Buchholz_102636426.pdf
- Charles J. Bashe, Lyle R. Johnson, John H. Palmer, and Emerson W. Pugh, “The Architecture of IBM’s Early Computers,” *IBM J. Res. Develop.* 25, no. 5 (September 1981).
- Charles J. Bashe, Lyle R. Johnson, John H. Palmer, and Emerson W. Pugh, *IBM’s Early Computers*, MIT Press, 1986.
- Mark Smotherman, “Organization Sketch of IBM Stretch,” Clemson. https://mark.people.clemson.edu/stretch.html — the best single map of the memos, and the place the Pomerene, Meagher, and Adams lines are quoted.
- IBM, “The IBM 7030, aka Stretch.” https://www.ibm.com/history/stretch
- *7090 Data Processing System*, general information manual, form D22-6508-2, August 1960. https://bitsavers.org/pdf/ibm/7090/D22-6508-2_709_7090_General_Information_Manual_Aug1960.pdf
- John Cocke and Harwood Kolsky, “The Virtual Memory in the Stretch Computer,” *Proc. EJCC*, December 1959. Smotherman links a Bitsavers scan. Their “virtual memory” is the lookahead, not a modern address space.
