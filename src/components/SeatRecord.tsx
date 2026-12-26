import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Address } from "viem";
import { useConnection } from "wagmi";
import { EXPLORER_URL, MAX_POINTER_BYTES, REGISTRY, sepolia } from "../config";
import { count, same, shortAddress } from "../lib/format";
import { useRefreshChain, useSeat, useTotals } from "../lib/queries";
import { buildReceipt, byteLength, parseTokenUri } from "../lib/receipt";
import { isBusy, useTransaction } from "../lib/useTransaction";
import type { Seat } from "../lib/chain";
import { SwitchButton, useWalletSheet } from "../wallet/Wallet";
import { Copy } from "./Copy";
import { TxStatus } from "./TxStatus";

type Props = { seatId: number; onSeat: (seatId: number) => void; subject?: Address; held: number[] };

export function SeatRecord({ seatId, onSeat, subject, held }: Props) {
  const { data: seat, isError, isPending, refetch } = useSeat(seatId);
  const stale = isError && !!seat;
  return (
    <section id="seat" className="panel" aria-labelledby="seat-title">
      <h2 id="seat-title">Seat record, anchor and receipt</h2>
      <SeatPicker seatId={seatId} onSeat={onSeat} subject={subject} held={held} />
      <div className="split">
        <div>
          {isError && (
            <div className="notice notice-error" role="alert">
              <p>Unable to load seat {seatId}. Check your connection and try again.</p>
              <button type="button" className="btn" onClick={() => refetch()}>Load seat {seatId}</button>
            </div>
          )}
          {stale && <h3 className="stale">Last loaded seat record</h3>}
          {seat ? <SeatView seatId={seatId} seat={seat} />
            : isPending && <div className="seat-art seat-art-empty">Loading seat {seatId}…</div>}
        </div>
        <div className="stack">
          <HolderActions key={seatId} seatId={seatId} seat={seat} stale={stale} onPin={() => onSeat(seatId)} />
          {seat && !seat.exited && <ReceiptView seatId={seatId} seat={seat} stale={stale} />}
        </div>
      </div>
    </section>
  );
}

function SeatPicker({ seatId, onSeat, subject, held }: Props) {
  const { data: totals } = useTotals();
  const [text, setText] = useState(String(seatId));
  const [error, setError] = useState("");
  useEffect(() => { setText(String(seatId)); setError(""); }, [seatId]);
  const last = totals?.registryIssued;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(text);
    if (!/^\d+$/.test(text.trim()) || value < 1 || (last !== undefined && value > last)) {
      setError(last ? `Enter a seat number from 1 to ${count(last)}.` : "Enter a whole number, 1 or higher.");
      return;
    }
    setError("");
    onSeat(value);
  };

  return (
    <div className="picker">
      <form onSubmit={submit} noValidate>
        <label htmlFor="seat-number">Seat number{last ? ` (1–${count(last)})` : ""}</label>
        <div className="field-row">
          <input id="seat-number" name="seat" type="text" inputMode="numeric" autoComplete="off" value={text}
            aria-invalid={!!error} aria-describedby={error ? "seat-error" : undefined} onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="btn">Open seat</button>
        </div>
        {error && <p id="seat-error" className="field-error">{error}</p>}
      </form>
      {subject && held.length > 0 && (
        <div>
          <label htmlFor="held">Held by {shortAddress(subject)}</label>
          <select id="held" value={held.includes(seatId) ? seatId : ""} onChange={(event) => onSeat(Number(event.target.value))}>
            {!held.includes(seatId) && <option value="" disabled>Choose one of {held.length}</option>}
            {held.map((id) => <option key={id} value={id}>Seat {id}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

function SeatView({ seatId, seat }: { seatId: number; seat: Seat }) {
  const meta = useMemo(() => {
    if (seat.exited) return undefined;
    try { return parseTokenUri(seat.tokenUri); } catch { return null; }
  }, [seat]);
  return (
    <>
      {seat.exited ? <div className="seat-art seat-art-empty">Seat {seatId} has exited. Its badge is gone, its pointers remain.</div>
        : meta ? <img className="seat-art" src={meta.image} width={360} height={224} alt={`On-chain badge for seat ${seatId}, ${meta.pool} pool`} />
        : <p className="notice notice-error">This seat’s on-chain metadata is not in the expected format, so its badge is not drawn.</p>}
      {!seat.exited && (
        <dl className="facts">
          <div><dt>Holder</dt><dd><a className="address" href={`${EXPLORER_URL}/address/${seat.holder}`}>{shortAddress(seat.holder)}</a></dd></div>
          {meta && <div><dt>Pool</dt><dd>{meta.pool}</dd></div>}
          <div><dt>Anchors</dt><dd>{count(seat.pointerCount)}</dd></div>
        </dl>
      )}
      <h3>Pointers</h3>
      {seat.pointers.length === 0 ? <p className="muted">Nothing anchored yet. The holder can add a DID or an ein: pointer.</p> : (
        <>
          <ol className="pointers" start={seat.firstPointer + 1}>
            {seat.pointers.map((pointer, index) => <li key={seat.firstPointer + index} value={seat.firstPointer + index + 1}><code><bdi>{pointer || "(empty)"}</bdi></code></li>)}
          </ol>
          {seat.firstPointer > 0 && <p className="muted">Showing the latest {seat.pointers.length} of {count(seat.pointerCount)}.</p>}
        </>
      )}
    </>
  );
}

function HolderActions({ seatId, seat, stale, onPin }: { seatId: number; seat?: Seat; stale: boolean; onPin: () => void }) {
  const { address, isConnected, chainId } = useConnection();
  const { openSheet } = useWalletSheet();
  const refresh = useRefreshChain();
  const anchor = useTransaction();
  const exit = useTransaction();
  const [pointer, setPointer] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const bytes = byteLength(pointer.trim());
  const isHolder = !!seat && !seat.exited && same(address, seat.holder);
  const ready = isHolder && chainId === sepolia.id;
  const blocked = stale || isBusy(anchor.state) || isBusy(exit.state);
  const settle = () => { void refresh(); setTimeout(refresh, 5_000); };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = bytes === 0 ? "Enter a pointer, such as did:plc:… or ein:…"
      : bytes > MAX_POINTER_BYTES ? `Shorten the pointer by ${bytes - MAX_POINTER_BYTES} ${bytes - MAX_POINTER_BYTES === 1 ? "byte" : "bytes"}.` : "";
    setError(problem);
    if (problem) { input.current?.focus(); return; }
    void anchor.run({ address: REGISTRY, functionName: "anchorPointer", args: [BigInt(seatId), pointer.trim()] }, address!, () => {
      settle();
      setPointer("");
      return `Pointer anchored to seat ${seatId}.`;
    });
  };

  const confirmExit = () => {
    dialog.current?.close();
    onPin(); // keep this seat in view once it no longer counts as held
    void exit.run({ address: REGISTRY, functionName: "exitSeat", args: [BigInt(seatId)] }, address!, () => {
      settle();
      return `Seat ${seatId} has exited.`;
    });
  };

  return (
    <div>
      <h3>Anchor or exit</h3>
      {ready ? (
        <>
          {stale && <p>You can anchor or exit once seat {seatId} loads again.</p>}
          <form onSubmit={submit} noValidate>
            <label htmlFor="pointer">Pointer</label>
            <div className="field-row">
              <input ref={input} id="pointer" name="pointer" type="text" value={pointer} placeholder="did:plc:… or ein:…"
                autoComplete="off" autoCapitalize="off" spellCheck={false}
                aria-invalid={!!error} aria-describedby={error ? "pointer-error pointer-hint" : "pointer-hint"}
                onChange={(event) => { setPointer(event.target.value); setError(""); }} />
              <button type="submit" className="btn btn-primary" disabled={blocked}>{isBusy(anchor.state) ? "Anchoring…" : "Anchor pointer"}</button>
            </div>
            {error && <p id="pointer-error" className="field-error">{error}</p>}
            <p id="pointer-hint" className="muted"><span className={bytes > MAX_POINTER_BYTES ? "over" : undefined}>{bytes} of {MAX_POINTER_BYTES} bytes.</span> Public and permanent, even after you exit. Never anchor a secret.</p>
          </form>
          <div className="exit-row">
            <button type="button" className="btn" disabled={blocked} onClick={() => dialog.current?.showModal()}>{isBusy(exit.state) ? "Exiting…" : `Exit seat ${seatId}`}</button>
          </div>
          <dialog ref={dialog} className="sheet" aria-labelledby="exit-title">
            <div className="sheet-body">
              <h2 id="exit-title">Exit seat {seatId}?</h2>
              <p>This burns the seat permanently. You cannot undo it, and you cannot claim from the same pool again. Anchored pointers stay public.</p>
              <div className="actions">
                <button type="button" className="btn" onClick={() => dialog.current?.close()}>Keep seat</button>
                <button type="button" className="btn btn-danger" disabled={blocked} onClick={confirmExit}>Exit seat {seatId}</button>
              </div>
            </div>
          </dialog>
        </>
      ) : seat?.exited ? <p className="muted">This seat has exited, so nothing more can be anchored to it.</p>
        : isHolder ? <><p>Switch network to change this seat.</p><SwitchButton /></>
        : isConnected ? <p className="muted">Only the holder of seat {seatId} can anchor a pointer to it or exit it.</p>
        : <><p>Connect the wallet that holds seat {seatId} to anchor a pointer or exit.</p><button type="button" className="btn" onClick={openSheet}>Connect holder wallet</button></>}
      <TxStatus state={anchor.state} />
      <TxStatus state={exit.state} />
    </div>
  );
}

function ReceiptView({ seatId, seat, stale }: { seatId: number; seat: Extract<Seat, { exited: false }>; stale: boolean }) {
  const receipt = useMemo(() => {
    try { return buildReceipt({ seatId, holder: seat.holder, tokenUri: seat.tokenUri, pointers: seat.pointers }); } catch { return undefined; }
  }, [seatId, seat]);
  const href = useMemo(() => receipt && URL.createObjectURL(new Blob([receipt.text], { type: "application/json" })), [receipt]);
  if (!receipt) return null;
  return (
    <div>
      <h3>SHA-256 receipt</h3>
      <p>Hashed in your browser from what the registry returned. The same seat state always gives the same hash.</p>
      {stale && <p className="notice">This receipt covers the last loaded record. The seat may have changed since.</p>}
      <div className="root">
        <div className="root-head"><span>Seat record</span><Copy value={receipt.recordHash} what="seat record SHA-256" /></div>
        <code className="hash" data-testid="record-hash">{receipt.recordHash}</code>
      </div>
      <div className="root">
        <div className="root-head"><span>Badge SVG</span><Copy value={receipt.svgHash} what="badge SHA-256" /></div>
        <code className="hash" data-testid="svg-hash">{receipt.svgHash}</code>
      </div>
      <a className="btn" href={href} download={receipt.fileName}>Download seat record</a>
      <details>
        <summary>Check it yourself</summary>
        <p>Run this on the downloaded file. It prints the seat record hash.</p>
        <pre tabIndex={0}><code>shasum -a 256 {receipt.fileName}</code></pre>
        <pre tabIndex={0}><code>{receipt.text}</code></pre>
      </details>
    </div>
  );
}
