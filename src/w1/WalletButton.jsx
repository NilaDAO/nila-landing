// The header's wallet button on the investor pages (executive decision 8 Dec, as the old nila.land's pill): "Connect
// a wallet" opens the Stellar wallet list; once connected it shows the account's USDC and its investment in the
// guarantee pool, and turns into Disconnect under the pointer. Texts approved 8 Dec.
import { useState } from "react";
import { useStellarWallet } from "./wallet.js";

const usdc = (v) => (Number(v) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function WalletButton({ style }) {
  const { who, view, connect, disconnect } = useStellarWallet();
  const [hover, setHover] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!who) {
    return (
      <button type="button" disabled={busy} style={{ ...style, border: 0, cursor: "pointer", fontFamily: "inherit" }}
              onClick={async () => { setBusy(true); try { await connect(); } catch { /* closed the list */ } setBusy(false); }}>
        Connect a wallet
      </button>
    );
  }
  const line = view
    ? `${view.balance == null ? "—" : usdc(view.balance)} USDC${view.invested > 0n ? ` · ${usdc(view.invested)} invested` : ""}`
    : `${who.slice(0, 4)}…${who.slice(-4)}`;
  return (
    <button type="button" onClick={disconnect} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
            title={who}
            style={{ ...style, border: `1px solid ${hover ? "rgba(239,68,68,0.3)" : "rgba(212,207,90,0.35)"}`, cursor: "pointer", fontFamily: "inherit",
                     background: hover ? "rgba(239,68,68,0.12)" : "rgba(212,207,90,0.12)", color: hover ? "#EF4444" : "#D4CF5A" }}>
      {hover ? "Disconnect" : line}
    </button>
  );
}
