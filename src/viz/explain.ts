/** Sourced "what went wrong" copy. Links are the ones cited in docs/HISTORY.md. */
export function explainHtml(): string {
  return `
  <div class="explain-card">
    <p class="kicker">What went wrong</p>
    <h2>The pipe was fast. The guess was expensive.</h2>
    <p>Stretch was built to outrun the IBM 704 by a factor of one hundred. It was the fastest computer in the world when Los Alamos received the first one in 1961. Across the work it was built for, it landed nearer thirty to forty times the 704, not one hundred.</p>
    <p>One reason is on this console. The instruction unit fetched ahead. On an arithmetic branch it assumed the branch would not be taken. When the branch was taken, lookahead rolled back: speculative index changes were undone, and the arithmetic unit sat idle while memory filled the pipe again.</p>
    <p>In May 1961 IBM cut the price of the 7030 from $13.5 million to $7.78 million and withdrew it from further sale.</p>
    <h3>What this model uses</h3>
    <ul>
      <li>300 ns index and lookahead clock. 2.1 µs core cycle, so a memory reference is seven clocks. Four banks.</li>
      <li>Four lookahead levels. Floating add 1.5 µs, floating multiply 2.7 µs.</li>
      <li>Index count-branches resolve in the instruction unit. Arithmetic branches are predicted not taken.</li>
      <li>A 7090-style run is the same toy program with no overlap: 2.18 µs cycle, floating add 14.0 µs, floating multiply 24.0 µs, other instructions 4.4 µs.</li>
    </ul>
    <h3>What it leaves out</h3>
    <p>One instruction per word, not the real mix of 32- and 64-bit instructions. No variable-field arithmetic, no interrupts, no store forwarding. A load uses one clock once the word has arrived — that transfer is not a published timing. Recovery is only the lost lookahead plus the refill. On the real machine a taken arithmetic branch was measured far slower still.</p>
    <p><button type="button" id="explain-close">Close</button></p>
    <p class="sources">Sources are linked in <a href="https://mark.people.clemson.edu/stretch.html">Smotherman’s organization sketch</a>, <a href="https://doi.org/10.1145/1460299.1460304">Bloch, EJCC 1959</a>, <a href="https://archive.computerhistory.org/resources/text/IBM/Stretch/pdfs/Buchholz_102636426.pdf">Buchholz, Planning a Computer System</a>, <a href="https://www.ibm.com/history/stretch">IBM’s Stretch history</a>, and the <a href="https://bitsavers.org/pdf/ibm/7090/D22-6508-2_709_7090_General_Information_Manual_Aug1960.pdf">7090 General Information Manual</a>. The full note is <span class="file">docs/HISTORY.md</span>.</p>
  </div>`;
}
