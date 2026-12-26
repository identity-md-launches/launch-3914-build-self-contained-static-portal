import type { ReactNode } from "react";
import { REVIEW_URL, SPEC_URL } from "../config";

const ROOTS = ["PHILO", "MATHEMATICS", "CODE"];

export function Constitution() {
  return (
    <section id="constitution" className="constitution" aria-labelledby="constitution-title">
      <div className="section-head">
        <div>
          <h2 id="constitution-title">The D@ constitution, in plain words</h2>
          <p className="muted">Five rules. Each one says whether the contracts enforce it or the union keeps it.</p>
        </div>
        <a href={SPEC_URL}>Read the full specification</a>
      </div>

      <Article title="Three pinned roots" keeper="union">
        <p>The D@ pins three roots. A D@ vote can amend them, up to five in all.</p>
        <ul className="roots">
          {ROOTS.map((root) => <li key={root}>{root}</li>)}
          <li className="root-open">Open to a vote</li>
          <li className="root-open">Open to a vote</li>
        </ul>
      </Article>

      <Article title="49 / 2 / 49, kept apart" keeper="contract">
        <p>1,470 seats for individuals, 60 for Zeroth, 1,470 for organisations and IMD BFT / Agent NFT Alpha seats. Each claim pool has its own list, its own counter and its own cap, so no pool can take a seat from another.</p>
        <p>The 60 Zeroth seats were issued once, at deployment. No more can ever be added.</p>
      </Article>

      <Article title="An honest rung on every verdict" keeper="union">
        <p>Every verdict states how strongly it is known. An error stays in the register, beside its correction.</p>
        <dl className="rungs">
          <div><dt><code>[exact]</code></dt><dd>Settled outright. The seat counts above adding up at one block is exact.</dd></div>
          <div><dt><code>[bounded computed]</code></dt><dd>Checked by computer up to a stated limit, such as the <a href={REVIEW_URL}>10,000 runs per fuzz test</a> on these contracts.</dd></div>
          <div><dt><code>[reading]</code></dt><dd>An interpretation, open to argument, such as what a root asks of its holders.</dd></div>
        </dl>
      </Article>

      <Article title="Leave whenever you choose" keeper="contract">
        <p>A seat cannot be sold, moved or taken away. Its holder can call <code>exitSeat</code> at any time, and nobody else can. Leaving burns the seat for good and does not restore the claim.</p>
      </Article>

      <Article title="No pooled treasury" keeper="contract">
        <p>Each seat is a non-transferable ERC-721. There is no ERC-20 token, shared wallet, transfer tax or administrator. The contracts have no function that accepts or pays out funds. You pay only the network’s gas.</p>
      </Article>
    </section>
  );
}

function Article({ title, keeper, children }: { title: string; keeper: "contract" | "union"; children: ReactNode }) {
  return (
    <article className="article">
      <div>
        <h3>{title}</h3>
        <p className="muted">{keeper === "contract" ? "Enforced by the contracts" : "Kept by the union, not by code"}</p>
      </div>
      <div className="article-body">{children}</div>
    </article>
  );
}
