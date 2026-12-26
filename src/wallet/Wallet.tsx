import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain, type Connector } from "wagmi";
import { reconnect } from "wagmi/actions";
import { sepolia, wagmiConfig } from "../config";
import { shortAddress } from "../lib/format";
import { OPEN_IN, isMobileBrowser } from "./open-in";
import { WALLET_ICONS } from "./wallet-icons";

type WalletContextValue = {
  openSheet: () => void;
  /** Opens the sheet and runs `then` once a wallet connects from it. Dismissing the sheet drops `then`. */
  connectThen: (then: () => void) => void;
};
const WalletContext = createContext<WalletContextValue>({ openSheet: () => {}, connectThen: () => {} });
export const useWalletSheet = () => useContext(WalletContext);

/** Restores only the wallet used last, so opening the page never loads a wallet SDK nobody asked for. */
function useReconnectRecent() {
  useEffect(() => {
    let stop: (() => void) | undefined;
    void (async () => {
      const recent = await wagmiConfig.storage?.getItem("recentConnectorId");
      if (!recent) return;
      const attempt = () => {
        const connector = wagmiConfig.connectors.find((item) => item.id === recent);
        if (!connector) return false;
        void reconnect(wagmiConfig, { connectors: [connector] });
        return true;
      };
      // Extensions announce themselves (EIP-6963) a moment after load.
      if (attempt()) return;
      const timer = setInterval(() => { if (attempt()) clearInterval(timer); }, 100);
      const limit = setTimeout(() => clearInterval(timer), 3_000);
      stop = () => { clearInterval(timer); clearTimeout(limit); };
    })();
    return () => stop?.();
  }, []);
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useReconnectRecent();
  const next = useRef<() => void>(undefined);
  const connectThen = useCallback((then?: () => void) => { next.current = then; setOpen(true); }, []);
  const openSheet = useCallback(() => connectThen(), [connectThen]);
  const close = useCallback(() => { next.current = undefined; setOpen(false); }, []);
  const connected = useCallback(() => { next.current?.(); next.current = undefined; }, []);
  const value = useMemo(() => ({ openSheet, connectThen }), [openSheet, connectThen]);
  return (
    <WalletContext value={value}>
      {children}
      {open && <ConnectSheet onClose={close} onConnected={connected} />}
    </WalletContext>
  );
}

function ConnectSheet({ onClose, onConnected }: { onClose: () => void; onConnected: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { isConnected } = useConnection();
  const connectors = useConnectors();
  const { mutate: connect, isPending, variables, error } = useConnect();

  // showModal gives the focus trap, the inert background, Escape and focus return.
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!isConnected) return;
    dialog.current?.close();
    onConnected();
  }, [isConnected, onConnected]);

  const named = connectors.some((item) => item.type === "injected" && item.id !== "injected");
  // A phone browser that announces a wallet (EIP-6963) can use it here; the others get the open-in links.
  const mobile = isMobileBrowser() && !named;
  const hasInjected = typeof (window as { ethereum?: unknown }).ethereum !== "undefined";
  const rows = [...connectors.filter((item) => item.type === "injected"), ...connectors.filter((item) => item.type !== "injected")]
    .filter((item) => !(item.id === "injected" && (named || !hasInjected)))
    .filter((item) => !mobile || item.type !== "injected");
  const label = (item: Connector) =>
    item.id === "injected" ? "Browser wallet" : item.id === "coinbaseWalletSDK" && mobile ? "Coinbase Smart Wallet" : item.name;

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id="sheet-title">Connect a wallet</h2>
          <button type="button" className="sheet-close" aria-label="Close" onClick={() => dialog.current?.close()}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" /></svg>
          </button>
        </div>
        <ul className="wallet-list">
          {mobile && OPEN_IN.map((wallet) => (
            <li key={wallet.id}>
              <a className="wallet-row" href={wallet.href(location.href)}>
                <WalletIcon src={WALLET_ICONS[wallet.id]} />Open in {wallet.name}
              </a>
            </li>
          ))}
          {rows.map((item) => {
            const opening = isPending && variables?.connector === item;
            return (
              <li key={item.uid}>
                <button type="button" className="wallet-row" disabled={isPending} onClick={() => connect({ connector: item })}>
                  <WalletIcon src={item.icon ?? WALLET_ICONS[item.id]} />{label(item)}
                  {opening && <span className="wallet-note">Opening…</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="small" role="status">
          {error && !isPending
            ? /reject|denied|closed/i.test(`${error.name} ${error.message}`)
              ? "The wallet declined the connection. Pick a wallet to try again."
              : "Unable to connect. Unlock the wallet, then pick it again."
            : !named && !hasInjected && !mobile
              ? "No browser wallet was found. Install one and reload, or use Coinbase Wallet."
              : ""}
        </p>
      </div>
    </dialog>
  );
}

function WalletIcon({ src }: { src?: string }) {
  // Icons an extension announces are its own data; only inline images are drawn, so nothing is fetched.
  return src?.trim().startsWith("data:image/")
    ? <img className="wallet-icon" width={28} height={28} src={src.trim()} alt="" />
    : <span className="wallet-icon wallet-icon-blank" aria-hidden="true" />;
}

/** The header control: connect, switch to Sepolia, or show who is connected. */
export function ConnectControl() {
  const { openSheet } = useWalletSheet();
  const { address, isConnected, chainId } = useConnection();
  const { mutate: disconnect } = useDisconnect();
  if (!isConnected || !address) return <button type="button" className="btn" onClick={openSheet}>Connect</button>;
  return (
    <div className="connected">
      {chainId === sepolia.id ? <span className="connected-address" title={address}>{shortAddress(address)}</span> : <SwitchButton />}
      <button type="button" className="btn" onClick={() => disconnect()}>Disconnect</button>
    </div>
  );
}

export function SwitchButton() {
  const { mutate: switchChain, isPending, isError } = useSwitchChain();
  return (
    <div className="switch">
      <button type="button" className="btn btn-primary" disabled={isPending} onClick={() => switchChain({ chainId: sepolia.id })}>
        {isPending ? "Switching…" : "Switch to Sepolia"}
      </button>
      <p className={isError ? "switch-error" : "visually-hidden"} role="status">{isError ? "The wallet did not switch. Choose Sepolia in the wallet." : ""}</p>
    </div>
  );
}
