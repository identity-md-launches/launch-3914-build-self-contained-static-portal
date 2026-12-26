import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Address } from "viem";
import { useConnection } from "wagmi";
import { Claim } from "./components/Claim";
import { Constitution } from "./components/Constitution";
import { Hero } from "./components/Hero";
import { Reconciliation } from "./components/Reconciliation";
import { SeatRecord } from "./components/SeatRecord";
import { EXPLORER_URL, HOMECOMING, REGISTRY, REPO_URL, SPEC_URL } from "./config";
import { same } from "./lib/format";
import { useHolders, useTotals } from "./lib/queries";
import { ConnectControl } from "./wallet/Wallet";

const SECTIONS = [
  { href: "#live", label: "Live seats" },
  { href: "#constitution", label: "Constitution" },
  { href: "#claim", label: "Claim" },
  { href: "#seat", label: "Seat record" },
];

/** The sticky header wraps on phones, so anchored headings clear its real height, not a guess. */
function useBarHeight(...changes: unknown[]) {
  const bar = useRef<HTMLElement>(null);
  const measure = () => document.documentElement.style.setProperty("--bar-height", `${bar.current?.offsetHeight ?? 0}px`);
  // At once when the wallet controls change, because connecting may scroll in the same turn.
  useLayoutEffect(measure, changes);
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(bar.current!, { box: "border-box" });
    return () => observer.disconnect();
  }, []);
  return bar;
}

export function App() {
  const { address, chainId } = useConnection();
  const bar = useBarHeight(address, chainId);
  const [subject, setSubject] = useState<Address>();
  const [chosenSeat, setChosenSeat] = useState<number>();

  // A newly connected wallet becomes the address in view.
  useEffect(() => {
    if (!address) return;
    setSubject(address);
    setChosenSeat(undefined);
  }, [address]);

  const { data: totals } = useTotals();
  const { data: roll } = useHolders(totals?.registryIssued, totals?.exited);
  const held = useMemo(
    () => (subject && roll ? roll.holders.flatMap((holder, index) => (holder && same(holder, subject) ? [index + 1] : [])) : []),
    [subject, roll],
  );
  const seatId = chosenSeat ?? held.at(-1) ?? 1;
  const look = (next: Address) => { setSubject(next); setChosenSeat(undefined); };

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="bar" ref={bar}>
        <div className="bar-in">
          <a className="brand" href="#top"><img src="./favicon.svg" width={36} height={36} alt="" />D@ Homecoming</a>
          <nav className="bar-nav" aria-label="Sections">{SECTIONS.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}</nav>
          <ConnectControl />
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <Hero />
        <Reconciliation />
        <Constitution />
        <Claim subject={subject} onSubject={look} onSeat={setChosenSeat} />
        <SeatRecord seatId={seatId} onSeat={setChosenSeat} subject={subject} held={held} />
      </main>
      <footer className="foot">
        <div className="foot-in">
          <nav aria-label="Sections, repeated">{SECTIONS.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}</nav>
          <dl className="contracts">
            <div><dt>Homecoming contract</dt><dd><a className="hash" href={`${EXPLORER_URL}/address/${HOMECOMING}`}>{HOMECOMING}</a></dd></div>
            <div><dt>Seat registry (DATSEAT)</dt><dd><a className="hash" href={`${EXPLORER_URL}/address/${REGISTRY}`}>{REGISTRY}</a></dd></div>
          </dl>
          <p>Sepolia testnet only. These test seats carry nothing over to a mainnet launch. <a href={REPO_URL}>Contract source</a> and <a href={SPEC_URL}>specification</a>.</p>
        </div>
      </footer>
    </>
  );
}
