import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { Address } from "viem";
import { readAccount, readHolders, readSeat, readTotals } from "./chain";

const EVERY = 30_000;

export const useTotals = () => useQuery({ queryKey: ["chain", "totals"], queryFn: readTotals, refetchInterval: EVERY });

export const useHolders = (issued?: number, exited?: number) =>
  useQuery({
    queryKey: ["chain", "holders", issued, exited],
    queryFn: () => readHolders(issued!),
    enabled: issued !== undefined,
    placeholderData: keepPreviousData,
    refetchInterval: 2 * EVERY,
  });

export const useAccountClaims = (account?: Address) =>
  useQuery({ queryKey: ["chain", "account", account?.toLowerCase()], queryFn: () => readAccount(account!), enabled: !!account });

export const useSeat = (seatId?: number) =>
  useQuery({ queryKey: ["chain", "seat", seatId], queryFn: () => readSeat(seatId!), enabled: !!seatId });

export function useRefreshChain() {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries({ queryKey: ["chain"] }), [client]);
}
