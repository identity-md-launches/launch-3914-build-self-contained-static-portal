import { useCallback, useRef, useState } from "react";
import { writeContract } from "wagmi/actions";
import type { Address, Hex, TransactionReceipt } from "viem";
import { wagmiConfig } from "../config";
import { explain, publicClient, simulate, writeRequest, type SeatCall } from "./chain";

export type TxState =
  | { status: "idle" }
  | { status: "checking" | "signing" }
  | { status: "pending" | "unconfirmed"; hash: Hex }
  | { status: "confirmed"; hash: Hex; note: string }
  | { status: "failed"; message: string; hash?: Hex };

export const isBusy = (state: TxState) => state.status === "checking" || state.status === "signing" || state.status === "pending";

/** Dry run, sign, wait, report. One transaction at a time per action. */
export function useTransaction() {
  const [state, setState] = useState<TxState>({ status: "idle" });
  const running = useRef(false);

  const run = useCallback(async (call: SeatCall, account: Address, onConfirmed: (receipt: TransactionReceipt) => string) => {
    if (running.current) return;
    running.current = true;
    let hash: Hex | undefined;
    try {
      setState({ status: "checking" });
      await simulate(call, account);
      setState({ status: "signing" });
      hash = await writeContract(wagmiConfig, writeRequest(call, account));
      setState({ status: "pending", hash });
      let cancelled = false;
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        timeout: 180_000,
        onReplaced: (replacement) => { cancelled = replacement.reason !== "repriced"; },
      });
      hash = receipt.transactionHash;
      if (cancelled) setState({ status: "failed", hash, message: "The transaction was replaced in your wallet, so nothing changed here." });
      else if (receipt.status !== "success") setState({ status: "failed", hash, message: "The transaction reverted on chain. Refresh and try again." });
      else setState({ status: "confirmed", hash, note: onConfirmed(receipt) });
    } catch (error) {
      // Once a hash exists the transaction was sent: a later error only means it could not be confirmed from here.
      setState(hash ? { status: "unconfirmed", hash } : { status: "failed", message: explain(error) });
    } finally {
      running.current = false;
    }
  }, []);

  const reset = useCallback(() => { if (!running.current) setState({ status: "idle" }); }, []);
  return { state, run, reset };
}
