import { useEffect, useRef, useState, type FormEvent } from "react";
import { getAddress, isAddress, parseEventLogs, type Address, type Hex } from "viem";
import { useConnection } from "wagmi";
import { homecomingAbi } from "../abi";
import { HOMECOMING, PROOFS_URL, sepolia } from "../config";
import { same, shortAddress } from "../lib/format";
import { findProof, listedWallets, proofFile, proofRoot, type ClaimPool } from "../lib/proofs";
import { useAccountClaims, useRefreshChain, useTotals } from "../lib/queries";
import { isBusy, useTransaction } from "../lib/useTransaction";
import { SwitchButton, useWalletSheet } from "../wallet/Wallet";
import { TxStatus } from "./TxStatus";

const POOL_NAME: Record<ClaimPool, string> = { individual: "Individual", organisation: "Organisation" };

type Props = { subject?: Address; onSubject: (address: Address) => void; onSeat: (seatId: number) => void };

export function Claim({ subject, onSubject, onSeat }: Props) {
  const { address, isConnected, chainId } = useConnection();
  const { openSheet } = useWalletSheet();
  const claims = useAccountClaims(subject);
  const isOwn = same(subject, address);
  const proofs = { individual: subject && findProof("individual", subject), organisation: subject && findProof("organisation", subject) };
  const listed = !!(proofs.individual || proofs.organisation);
  const claimable = !!claims.data && ((!!proofs.individual && !claims.data.individual) || (!!proofs.organisation && !claims.data.organisation));

  return (
    <section id="claim" className="panel" aria-labelledby="claim-title">
      <h2 id="claim-title">Claim your seat</h2>
      <p className="measure">An address can claim one seat from each list it is on. Your proof is looked up here, in the page, and matched for you.</p>

      <div className="split split-claim">
        <AddressForm subject={subject} onSubject={onSubject} />

        <div className="result">
          {!subject ? (
            <>
              <h3>No address yet</h3>
              <p>Connect a wallet or enter an address to see which lists it is on.</p>
              <button type="button" className="btn btn-primary" onClick={openSheet}>Connect wallet</button>
            </>
          ) : (
            <>
              <h3>{isOwn ? "Your wallet" : "Address"} <span className="address" title={subject}>{shortAddress(subject)}</span></h3>
              <p role="status">
                {!listed ? "This address is on neither Sepolia test list, so it cannot claim."
                  : proofs.individual && proofs.organisation ? "On both lists: two claims, one per pool."
                  : `On the ${proofs.individual ? "individuals" : "organisations"} list: one claim.`}
              </p>

              {(["individual", "organisation"] as const).map((pool) => (
                <PoolClaim
                  key={`${pool}-${subject}`}
                  pool={pool}
                  account={subject}
                  proof={proofs[pool]}
                  claimed={claims.data?.[pool]}
                  failed={claims.isError}
                  canSign={isOwn && chainId === sepolia.id}
                  onSeat={onSeat}
                />
              ))}

              {claims.isError && (
                <p className="notice notice-error" role="alert">
                  Unable to read claim status. <button type="button" className="btn btn-small" onClick={() => claims.refetch()}>Try again</button>
                </p>
              )}
              {claimable && !isConnected && <button type="button" className="btn btn-primary" onClick={openSheet}>Connect this wallet to claim</button>}
              {claimable && isConnected && !isOwn && (
                <p className="notice">
                  Only this address can use its proof. You are connected as {shortAddress(address!)}.{" "}
                  <button type="button" className="btn btn-small" onClick={() => onSubject(address!)}>Show my wallet</button>
                </p>
              )}
              {claimable && isOwn && chainId !== sepolia.id && (
                <div className="notice"><p>Your wallet is on another network.</p><SwitchButton /></div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function AddressForm({ subject, onSubject }: { subject?: Address; onSubject: (address: Address) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [startOpen] = useState(() => matchMedia("(min-width: 52rem)").matches);
  useEffect(() => { if (subject) { setText(subject); setError(""); } }, [subject]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (!isAddress(value, { strict: false })) {
      setError("Enter a full address: 0x followed by 40 letters and digits.");
      input.current?.focus();
      return;
    }
    setError("");
    onSubject(getAddress(value));
  };

  return (
    <div id="check">
      <form onSubmit={submit} noValidate>
        <label htmlFor="address">Ethereum address</label>
        <div className="field-row">
          <input
            ref={input} id="address" name="address" type="text" value={text} placeholder="0x…"
            autoComplete="off" autoCapitalize="off" spellCheck={false}
            aria-invalid={!!error} aria-describedby={error ? "address-error" : undefined}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="btn">Check address</button>
        </div>
        {error && <p id="address-error" className="field-error">{error}</p>}
      </form>

      <details open={startOpen}>
        <summary>Addresses on the Sepolia test lists</summary>
        <ul className="listed">
          {listedWallets.map((wallet) => (
            <li key={wallet.account}>
              <button type="button" className="listed-row" aria-pressed={same(wallet.account, subject)} onClick={() => onSubject(getAddress(wallet.account))}>
                <span className="address">{shortAddress(wallet.account)}</span>
                <span>{wallet.pools.map((pool) => POOL_NAME[pool]).join(", ")}{same(wallet.account, proofFile.zerothHolder) && ", Zeroth holder"}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="muted">Only the Zeroth holder is a working wallet. The others are synthetic entries with no published key. All proofs come from the <a href={PROOFS_URL}>launch repository</a>.</p>
      </details>
    </div>
  );
}

type PoolProps = {
  pool: ClaimPool; account: Address; proof?: Hex[]; claimed?: boolean; failed: boolean; canSign: boolean; onSeat: (seatId: number) => void;
};

function PoolClaim({ pool, account, proof, claimed, failed, canSign, onSeat }: PoolProps) {
  const { data: totals } = useTotals();
  const refresh = useRefreshChain();
  const { state, run } = useTransaction();
  const [seat, setSeat] = useState<number>();
  const name = POOL_NAME[pool];
  const root = pool === "individual" ? totals?.individualsRoot : totals?.orgsRoot;
  const verified = proof && root ? same(proofRoot(account, proof), root) : undefined;

  const claim = () =>
    run(
      { address: HOMECOMING, functionName: pool === "individual" ? "claimIndividual" : "claimOrg", args: [proof!] },
      account,
      (receipt) => {
        const [log] = parseEventLogs({ abi: homecomingAbi, eventName: "SeatClaimed", logs: receipt.logs });
        void refresh();
        setTimeout(refresh, 5_000); // the wallet's own RPC can trail by a block
        if (!log) return "Claim confirmed.";
        const seatId = Number(log.args.seatId);
        setSeat(seatId);
        onSeat(seatId);
        return `Claim confirmed. You hold seat ${seatId}.`;
      },
    );

  return (
    <div className="pool-claim" data-testid={`claim-${pool}`}>
      <div className="pool-claim-head">
        <h4>{name} seat</h4>
        <span>{!proof ? "Not on this list" : claimed ? "Already claimed" : claimed === false ? "Ready to claim" : failed ? "Status unknown" : "Checking…"}</span>
      </div>
      {proof && (
        <details>
          <summary>Merkle proof{verified === undefined ? "" : verified ? " (resolves to the on-chain root)" : " (does not resolve to the on-chain root)"}</summary>
          <ol className="proof">{proof.map((node) => <li key={node}><code className="hash">{node}</code></li>)}</ol>
        </details>
      )}
      {proof && claimed === false && canSign && (
        <button type="button" className="btn btn-primary" disabled={isBusy(state)} onClick={claim}>
          {isBusy(state) ? "Claiming…" : `Claim ${name.toLowerCase()} seat`}
        </button>
      )}
      <TxStatus state={state}>{seat && <a href="#seat">Open seat {seat}</a>}</TxStatus>
    </div>
  );
}
