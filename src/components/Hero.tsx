import { useConnection } from "wagmi";
import { count } from "../lib/format";
import { useTotals } from "../lib/queries";
import { useWalletSheet } from "../wallet/Wallet";
import { SeatPlan } from "./SeatPlan";

export function Hero() {
  const { data, isError } = useTotals();
  const { isConnected } = useConnection();
  const { connectThen } = useWalletSheet();
  const goToClaim = () => document.getElementById("claim")?.scrollIntoView();

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">Come home. <em>Take your seat.</em></h1>
        <p className="lede">The Sovereign D@ is a union of 3,000 soulbound seats, now open on the Sepolia testnet.</p>
        <div className="actions">
          {isConnected
            ? <a className="btn btn-primary" href="#claim">Claim a seat</a>
            : <button type="button" className="btn btn-primary" onClick={() => connectThen(goToClaim)}>Connect to claim</button>}
          <a className="btn" href="#check">Check an address</a>
        </div>
      </div>
      <figure className="hero-plan">
        <SeatPlan totals={data} />
        <figcaption>
          <ul className="plan-key">
            <li><span className="swatch swatch-a" />Individuals 49%</li>
            <li><span className="swatch swatch-z" />Zeroth 2%</li>
            <li><span className="swatch swatch-b" />Organisations 49%</li>
          </ul>
          <p className="plan-count">
            {data ? <><strong>{count(data.issued)}</strong> of 3,000 seats issued</> : isError ? "Live counts are unavailable" : "Reading live counts…"}
          </p>
        </figcaption>
      </figure>
    </section>
  );
}
