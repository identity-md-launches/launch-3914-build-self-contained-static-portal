import { CAPS, EXPLORER_URL, HOMECOMING, PROOFS_URL, REGISTRY } from "../config";
import { count, same } from "../lib/format";
import { embeddedRoot } from "../lib/proofs";
import { useRefreshChain, useTotals } from "../lib/queries";
import type { Totals } from "../lib/chain";
import { Copy } from "./Copy";

const POOLS = [
  { key: "individuals", tone: "a", name: "Individuals", code: "Pool A", share: "49%", cap: CAPS.individual },
  { key: "zeroth", tone: "z", name: "Zeroth", code: "Pool Z", share: "2%", cap: CAPS.zeroth },
  { key: "organisations", tone: "b", name: "Organisations and agents", code: "Pool B", share: "49%", cap: CAPS.organisation },
] as const;

function checks(t: Totals) {
  return [
    { label: "Pools add up to seats issued", detail: `${count(t.individuals)} + ${count(t.zeroth)} + ${count(t.organisations)} = ${count(t.registryIssued)}`, ok: t.individuals + t.zeroth + t.organisations === t.registryIssued },
    { label: "Both contracts agree on seats issued", detail: `${count(t.issued)} = ${count(t.registryIssued)}`, ok: t.issued === t.registryIssued },
    { label: "Issued minus exited is the live supply", detail: `${count(t.registryIssued)} − ${count(t.exited)} = ${count(t.supply)}`, ok: t.registryIssued - t.exited === t.supply },
    { label: "Every pool is within its cap", detail: `${count(t.issued)} ≤ ${count(CAPS.total)}`, ok: t.individuals <= CAPS.individual && t.zeroth === CAPS.zeroth && t.organisations <= CAPS.organisation },
    { label: "The two contracts name each other", detail: "registry() and minter()", ok: same(t.boundRegistry, REGISTRY) && same(t.minter, HOMECOMING) },
  ];
}

export function Reconciliation() {
  const { data, isError, isFetching } = useTotals();
  const refresh = useRefreshChain();
  const value = (n?: number) => (n === undefined ? <span className="pending" aria-label="Not loaded">–</span> : count(n));
  const roots = [
    { label: "Individuals Merkle root", live: data?.individualsRoot, embedded: embeddedRoot("individual") },
    { label: "Organisations Merkle root", live: data?.orgsRoot, embedded: embeddedRoot("organisation") },
  ];

  return (
    <section id="live" className="panel" aria-labelledby="live-title">
      <div className="section-head">
        <div>
          <h2 id="live-title">Live seat reconciliation</h2>
          <p className="muted">
            {data
              ? <>Sepolia block <a href={`${EXPLORER_URL}/block/${data.block}`}>{count(data.block)}</a>, read through {data.source === "wallet" ? "your wallet" : "publicnode.com"}. Updates every 30 seconds.</>
              : isError ? "Nothing has been read from the contracts yet." : "Reading both contracts…"}
          </p>
        </div>
        <button type="button" className="btn" onClick={refresh} disabled={isFetching}>{isFetching ? "Refreshing…" : "Refresh"}</button>
      </div>

      {isError && (
        <p className="notice notice-error" role="alert">
          {data ? "Unable to refresh. These are the last counts that loaded." : "Unable to reach Sepolia. Check your connection, then select Refresh."}
        </p>
      )}

      <table className="pools">
        <thead>
          <tr><th scope="col">Pool</th><th scope="col">Issued</th><th scope="col">Open</th></tr>
        </thead>
        <tbody>
          {POOLS.map((pool) => (
            <tr key={pool.key}>
              <th scope="row"><span className={`swatch swatch-${pool.tone}`} />{pool.name}<span className="muted pool-code">{pool.code}, {pool.share} of all seats</span></th>
              <td data-testid={`pool-${pool.key}`}><strong>{value(data?.[pool.key])}</strong> / {count(pool.cap)}</td>
              <td>{value(data && pool.cap - data[pool.key])}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="figures">
        <div><dt>Seats issued</dt><dd data-testid="issued">{value(data?.issued)}</dd><span className="muted">totalSeatsIssued, exits included</span></div>
        <div><dt>Seats exited</dt><dd data-testid="exited">{value(data?.exited)}</dd><span className="muted">exitedSeats, never reissued</span></div>
        <div><dt>Live supply</dt><dd data-testid="supply">{value(data?.supply)}</dd><span className="muted">totalSupply, seats held now</span></div>
      </dl>

      <div className="split">
        <div>
          <h3>Do the numbers agree?</h3>
          <ul className="checks">
            {data
              ? checks(data).map((check) => (
                <li key={check.label}>
                  <Mark ok={check.ok} />
                  <span>{check.label}<span className="muted check-detail">{check.detail}</span></span>
                </li>
              ))
              : <li className="muted">The checks run once the counts load.</li>}
          </ul>
        </div>
        <div>
          <h3>Merkle roots</h3>
          {roots.map((root) => (
            <div className="root" key={root.label}>
              <div className="root-head"><span>{root.label}</span>{root.live && <Copy value={root.live} what={root.label} />}</div>
              <code className="hash">{root.live ?? "Not loaded"}</code>
              {root.live && (
                <p className="root-match">
                  <Mark ok={same(root.live, root.embedded)} />
                  <span>{same(root.live, root.embedded) ? "Matches" : "Does not match"} the <a href={PROOFS_URL}>published proof file</a></span>
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <svg className={ok ? "mark mark-ok" : "mark mark-bad"} viewBox="0 0 20 20" role="img" aria-label={ok ? "Pass:" : "Fail:"}>
      <path d={ok ? "M4 10.5l4 4 8-9" : "M5 5l10 10M15 5L5 15"} fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}
