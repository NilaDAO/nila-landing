// nila.land/invest (executive decision 7 Dec; texts approved 7 Dec): USDC from Polygon to the investor's own Stellar
// account by CCTP, then into the senior guarantee pool, all in the browser with the investor's own wallets. Unlisted
// until linked; Meet the unions' "Invest in this mix" opens it with ?mix=index or ?mix=<union G…>:<bp>,…
// The burn hash stays in the link (?burn=0x…), so a closed tab carries on at "Receive on Stellar".
// Texts marked NEW wait for approval.
import { useEffect, useState } from "react";
import { Address, xdr } from "@stellar/stellar-sdk";
import { UNIT, addr, connect, i128, load, read, send, usdc, SENIOR } from "../senior/chain";
import { addTrustline, attestation, burn, connectEvm, hasTrustline, receive, usdc6 } from "./cctp";

const ink = "#F2EFE8", quiet = "#9A968E", line = "#2A2926", accent = "#E8B44C";
const box = { border: `1px solid ${line}`, borderRadius: 12, padding: 16, marginTop: 16 };
const btn = (on = true) => ({
  width: "100%", padding: "14px 16px", marginTop: 12, borderRadius: 10, border: 0, fontSize: 16, fontWeight: 600,
  background: on ? accent : line, color: on ? "#0A0A0A" : quiet, cursor: on ? "pointer" : "default",
});
const field = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 6, padding: 12, borderRadius: 10,
  border: `1px solid ${line}`, background: "#141413", color: ink, fontSize: 16 };
const h2 = { fontSize: 18, margin: "0 0 4px" };
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const UNION_NAMES = { GCDSPDDG6H343Y3E24DOYJNC6CBSCC6GIPJXF6HED4DLLXKCEKKLXEXW: "Mother Theresa Union" };

/** ?mix=index, or union:bp pairs; anything unreadable counts as the index. */
function mixFromLink() {
  const m = new URLSearchParams(location.search).get("mix") || "index";
  if (m === "index") return [];
  const parts = m.split(",").map((p) => p.split(":")).filter(([u, bp]) => u?.startsWith("G") && Number(bp) > 0)
    .map(([u, bp]) => ({ union: u, bp: Math.round(Number(bp)) }));
  return parts.reduce((t, p) => t + p.bp, 0) === 10_000 ? parts : [];
}

// senior.set_split's Vec<Part>: a contracttype struct is a map with its field names as symbols, in order.
const partsScVal = (parts) => xdr.ScVal.scvVec(parts.map((p) => xdr.ScVal.scvMap([
  new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("bp"), val: xdr.ScVal.scvU32(p.bp) }),
  new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("union"), val: new Address(p.union).toScVal() }),
])));

function setLink(burnHash) {
  const q = new URLSearchParams(location.search);
  if (burnHash) q.set("burn", burnHash); else q.delete("burn");
  history.replaceState(null, "", `${location.pathname}?${q}`);
}

export default function Invest() {
  const [mix] = useState(mixFromLink);
  const [evm, setEvm] = useState(null);            // { address, balance }
  const [who, setWho] = useState(null);            // Stellar account
  const [trust, setTrust] = useState(true);
  const [amount, setAmount] = useState("");
  const [burnHash, setBurnHash] = useState(() => new URLSearchParams(location.search).get("burn"));
  const [att, setAtt] = useState(null);
  const [arrived, setArrived] = useState(null);   // 6-decimal units
  const [st, setSt] = useState(null);
  const [invest, setInvest] = useState("");
  const [step, setStep] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    document.body.style.background = "#0A0A0A";
    document.title = "Invest · Nila";
  }, []);

  // Wait for Circle's attestation once a burn is known (every 10 s; Iris allows far more).
  useEffect(() => {
    if (!burnHash || att || arrived) return undefined;
    let stop = false;
    const tick = async () => {
      try { const a = await attestation(burnHash); if (stop) return; if (a) { setAtt(a); return; } } catch { /* retry */ }
      if (!stop) setTimeout(tick, 10_000);
    };
    tick();
    return () => { stop = true; };
  }, [burnHash, att, arrived]);

  const act = async (fn) => {
    setBusy(true); setErr("");
    try { await fn(); } catch (e) { setErr(e?.shortMessage || e?.message || String(e)); }
    setBusy(false); setStep("");
  };
  const refresh = (a = who) => load(a).then(setSt);

  const doEvm = () => act(async () => setEvm(await connectEvm()));
  const doStellar = () => act(async () => {
    const a = await connect();
    setWho(a);
    setTrust(await hasTrustline(a));
    await refresh(a);
  });
  const units6 = (() => { try { return BigInt(Math.round(Number(amount) * 1e6)); } catch { return 0n; } })();
  const canBurn = evm && who && trust && !burnHash && units6 > 0n && units6 <= evm.balance;
  const doBurn = () => act(async () => {
    const h = await burn(units6, who, setStep);
    setBurnHash(h); setLink(h);
  });
  const doReceive = () => act(async () => {
    await receive(who, att);
    setArrived(att.amount); setLink(null);
    await refresh();
  });
  const doTrust = () => act(async () => { await addTrustline(who); setTrust(await hasTrustline(who)); });

  const unitsIn = (() => { try { return BigInt(Math.round(Number(invest) * Number(UNIT))); } catch { return 0n; } })();
  const canInvest = st?.accepted && unitsIn > 0n && unitsIn <= st.balance;
  const doInvest = () => act(async () => {
    await send(who, "deposit", [addr(who), i128(unitsIn)]);
    // The mix: only once senior has set_split (the split upgrade); before it, every share counts for the index.
    if (mix.length) {
      const can = await read(SENIOR, "split", [addr(who)]).then(() => true, () => false);
      if (can) await send(who, "set_split", [addr(who), partsScVal(mix)]);
    }
    setInvest("");
    await refresh();
  });

  const mixLine = mix.length
    ? mix.map((p) => `${Math.round(p.bp / 100)}% ${UNION_NAMES[p.union] || short(p.union)}`).join(", ")
    : "Index";

  return (
    <main style={{ minHeight: "100vh", color: ink, font: "16px/1.5 system-ui, sans-serif", padding: "48px 16px" }}>
      <div style={{ maxWidth: 520, margin: "0 auto" }}>
        <h1 style={{ fontSize: 28, margin: 0 }}>Invest</h1>

        {/* 1 · Your wallets */}
        <section style={box}>
          <h2 style={h2}>1 · Your wallets</h2>
          {evm
            // NEW: the connected EVM wallet and its USDC.
            ? <p style={{ margin: "8px 0 0" }}>EVM: {short(evm.address)} · {usdc6(evm.balance)} USDC on Polygon</p>
            : <button type="button" style={btn(!busy)} disabled={busy} onClick={doEvm}>Connect EVM wallet</button>}
          {who
            // NEW: the connected Stellar account.
            ? <p style={{ margin: "8px 0 0" }}>Stellar: {short(who)}</p>
            : <button type="button" style={btn(!busy)} disabled={busy} onClick={doStellar}>Connect Stellar wallet</button>}
          <p style={{ color: quiet, fontSize: 14 }}>
            Your USDC moves from Polygon to your own Stellar account by Circle&apos;s CCTP. Nila never holds it on the way.
          </p>
          {who && !trust && (
            <>
              {/* NEW: a classic account needs a USDC trustline before Circle's forwarder can pay it. */}
              <p style={{ color: quiet, fontSize: 14 }}>Your Stellar account does not hold USDC yet. Add it once, then send.</p>
              <button type="button" style={btn(!busy)} disabled={busy} onClick={doTrust}>Add USDC to my Stellar account</button>
            </>
          )}
        </section>

        {/* 2 · Move USDC to Stellar */}
        <section style={box}>
          <h2 style={h2}>2 · Move USDC to Stellar</h2>
          {!burnHash && !arrived && (
            <>
              <label style={{ color: quiet, fontSize: 14 }}>
                Amount (USDC)
                <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} style={field} />
              </label>
              <button type="button" disabled={busy || !canBurn} style={btn(!busy && canBurn)} onClick={doBurn}>Send from Polygon</button>
            </>
          )}
          {burnHash && !att && !arrived && (
            <p style={{ color: quiet }}>Burned on Polygon. Circle confirms the transfer, usually within 20 minutes.</p>
          )}
          {burnHash && att && !arrived && (
            <>
              <p style={{ color: quiet }}>Burned on Polygon. Circle confirms the transfer, usually within 20 minutes.</p>
              <button type="button" disabled={busy || !who} style={btn(!busy && !!who)} onClick={doReceive}>Receive on Stellar</button>
              <p style={{ color: quiet, fontSize: 14 }}>Your Stellar wallet signs; this costs a little XLM.</p>
            </>
          )}
          {arrived && <p>Arrived: {usdc6(arrived)} USDC in your Stellar account.</p>}
        </section>

        {/* 3 · Invest in the guarantee pool */}
        <section style={box}>
          <h2 style={h2}>3 · Invest in the guarantee pool</h2>
          <p style={{ margin: "8px 0 0" }}>Your mix: {mixLine}</p>
          {st && !st.accepted && (
            <p style={{ color: quiet }}>The trust accepts an investor after an identity check. Write to info@nila.land.</p>
          )}
          {st?.accepted && (
            <>
              <div style={{ marginTop: 8 }}>Your investment: {usdc(st.value)} USDC</div>
              <div style={{ color: quiet }}>Room in the pool: {usdc(st.room)} USDC</div>
              <label style={{ color: quiet, fontSize: 14, display: "block", marginTop: 12 }}>
                {/* NEW: the label shows the account's USDC on Stellar. */}
                USDC ({usdc(st.balance)} in your Stellar account)
                <input type="number" min="0" step="0.01" value={invest} onChange={(e) => setInvest(e.target.value)} style={field} />
              </label>
              <button type="button" disabled={busy || !canInvest} style={btn(!busy && canInvest)} onClick={doInvest}>Invest</button>
            </>
          )}
          <p style={{ color: quiet, fontSize: 14 }}>
            The guarantee pool covers the voucher part of a default and earns the guarantee fees on every voucher. To
            take money out, ask 14 days ahead.
          </p>
        </section>

        {/* NEW: the wallet steps while a call is on its way. */}
        {busy && (
          <p style={{ color: quiet }}>
            {step === "approve" ? "Allow the USDC in your EVM wallet…" : step === "burn" ? "Confirm the send in your EVM wallet…" : "Confirm in your wallet…"}
          </p>
        )}
        {err && <p style={{ color: "#E5735C" }}>{err}</p>}
      </div>
    </main>
  );
}
