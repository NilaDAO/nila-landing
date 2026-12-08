// The connected Stellar wallet of nila.land's investor pages (/unions, /invest; executive decision 8 Dec, as the old
// nila.land's connect pill): the address is remembered on this browser, its USDC and its guarantee-pool investment
// read from the chain. Connecting opens the Stellar Wallets Kit list (MetaMask, Freighter/Varial, xBull, …).
import { useCallback, useEffect, useState } from "react";
import { SENIOR, USDC, addr, connect, connectWith, read } from "../senior/chain";

const KEY = "nila.wallet.stellar";
const EVT = "nila-wallet";
/** Ask every wallet view on the page to read again (after a deposit, a receive, a trustline). */
export const walletChanged = () => window.dispatchEvent(new Event(EVT));
const saved = () => { try { return localStorage.getItem(KEY) || null; } catch { return null; } };

/** USDC in the account and the value of its guarantee-pool shares (7 decimals); a read that fails counts as unknown. */
export async function glance(who) {
  const [bal, hold] = await Promise.all([
    read(USDC, "balance", [addr(who)]).catch(() => null),
    read(SENIOR, "holding", [addr(who)]).catch(() => null),
  ]);
  return { balance: bal == null ? null : BigInt(bal), invested: hold ? BigInt(hold[1]) : 0n };
}

export function useStellarWallet() {
  const [who, setWho] = useState(saved);
  const [view, setView] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const on = () => { setWho(saved()); setTick((t) => t + 1); };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const refresh = useCallback(() => (who ? glance(who).then(setView, () => setView(null)) : setView(null)), [who, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, [refresh]);
  const set = (a) => { try { a ? localStorage.setItem(KEY, a) : localStorage.removeItem(KEY); } catch { /* private mode */ } window.dispatchEvent(new Event(EVT)); };
  return {
    who, view, refresh,
    connect: async () => { const a = await connect(); set(a); return a; },
    connectWith: async (id) => { const a = await connectWith(id); set(a); return a; },
    disconnect: () => set(null),
  };
}
