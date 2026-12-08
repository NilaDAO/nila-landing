// The connected Stellar wallet of nila.land's investor pages (/unions, /invest; executive decision 8 Dec, as the old
// nila.land's connect pill): the address is remembered on this browser, its USDC and its guarantee-pool investment
// read from the chain. Connecting opens the Stellar Wallets Kit list (MetaMask, Freighter/Varial, xBull, …).
import { useCallback, useEffect, useState } from "react";
import { SENIOR, USDC, addr, connect, connectWith, currentAccount, read } from "../senior/chain";

const KEY = "nila.wallet.stellar";
const NAME = "nila.wallet.stellar.name";   // the wallet's name (8 Dec: shown on step 1)
const EVT = "nila-wallet";
/** MetaMask connected but gave no Stellar account (the kit's "No address selected", 8 Dec): the invest steps open on
 *  step 1, where MetaMask can create one. */
export const NO_STELLAR = "nila-no-stellar";
const noStellarSeen = (e) => {
  if (!String(e?.message || e || "").includes("No address selected")) return;
  window.dispatchEvent(new Event(NO_STELLAR));
};

/** Ask every wallet view on the page to read again (after a deposit, a receive, a trustline). */
export const walletChanged = () => window.dispatchEvent(new Event(EVT));
const saved = () => { try { return localStorage.getItem(KEY) || null; } catch { return null; } };
const savedName = () => { try { return localStorage.getItem(NAME) || null; } catch { return null; } };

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
  // 8 Dec: follow the account selected in the wallet: asked again each time the page comes back into view (a switch
  // is made in the wallet's own window). Only once connected; a wallet that does not answer changes nothing.
  useEffect(() => {
    if (!who) return undefined;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await currentAccount();
      if (r?.address && r.address !== saved()) set(r);
    };
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => { window.removeEventListener("focus", look); document.removeEventListener("visibilitychange", look); };
  }, [who]);
  const refresh = useCallback(() => (who ? glance(who).then(setView, () => setView(null)) : setView(null)), [who, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, [refresh]);
  const set = (r) => {
    try {
      if (r?.address) { localStorage.setItem(KEY, r.address); r.name ? localStorage.setItem(NAME, r.name) : localStorage.removeItem(NAME); }
      else { localStorage.removeItem(KEY); localStorage.removeItem(NAME); }
    } catch { /* private mode */ }
    window.dispatchEvent(new Event(EVT));
  };
  return {
    who, name: who ? savedName() : null, view, refresh,
    connect: async () => { try { const r = await connect(); set(r); return r.address; } catch (e) { noStellarSeen(e); throw e; } },
    connectWith: async (id) => { try { const r = await connectWith(id); set(r); return r.address; } catch (e) { noStellarSeen(e); throw e; } },
    disconnect: () => set(null),
  };
}
