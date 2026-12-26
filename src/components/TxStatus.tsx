import type { ReactNode } from "react";
import { EXPLORER_URL } from "../config";
import type { TxState } from "../lib/useTransaction";

/** The live region stays mounted while its text changes, so each step is announced. */
export function TxStatus({ state, children }: { state: TxState; children?: ReactNode }) {
  const tone = state.status === "failed" ? "notice notice-error" : state.status === "confirmed" ? "notice notice-ok" : "notice";
  const text = {
    idle: "",
    checking: "Checking the call against the contract…",
    signing: "Confirm the transaction in your wallet.",
    pending: "Sent. Waiting for Sepolia to include it…",
    unconfirmed: "Sent, but not confirmed from here. Follow it on Etherscan before you try again.",
    confirmed: state.status === "confirmed" ? state.note : "",
    failed: state.status === "failed" ? state.message : "",
  }[state.status];
  const hash = "hash" in state ? state.hash : undefined;
  return (
    <div role="status">
      {state.status !== "idle" && (
        <p className={tone}>
          {text} {hash && <a href={`${EXPLORER_URL}/tx/${hash}`}>View the transaction</a>} {state.status === "confirmed" && children}
        </p>
      )}
    </div>
  );
}
