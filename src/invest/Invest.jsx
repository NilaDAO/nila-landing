// nila.land/invest (executive decision 7 Dec; texts approved 7 Dec): USDC from Polygon to the investor's own Stellar
// account by CCTP, then into the senior guarantee pool, all in the browser with the investor's own wallets. Unlisted
// until linked; Meet the unions' "Invest in this mix" opens it. No per-union split (dropped 8 Dec): one pool, one share price.
// The burn hash stays in the link (?burn=0x…), so a closed tab carries on at "Receive on Stellar".
// Texts marked NEW were approved 7 Dec; the identity check's 8 Dec.
import { useEffect, useState } from "react";
import { UNIT, addr, connect, i128, load, send, usdc } from "../senior/chain";
import { addTrustline, attestation, burn, connectEvm, hasTrustline, receive, usdc6 } from "./cctp";
import { getInvestor, putInvestor, signIn } from "./kyc";

// The identity check (texts approved 8 Dec): SEP-9 names as the anchor stores them.
const ID_FIELDS = [
  ["first_name", "Full name as on your passport", "text"],
  ["birth_date", "Date of birth", "date"],
  ["id_number", "Passport number", "text"],
  ["id_country_code", "Country of the passport", "text"],
  ["address_country_code", "Country you live in", "text"],
  ["source_of_funds", "Where the money comes from", "text"],
];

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

function setLink(burnHash) {
  const q = new URLSearchParams(location.search);
  if (burnHash) q.set("burn", burnHash); else q.delete("burn");
  history.replaceState(null, "", `${location.pathname}?${q}`);
}

export default function Invest() {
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
  const [token, setToken] = useState(null);
  const [kyc, setKyc] = useState(null);         // the anchor's /investor answer
  const [idForm, setIdForm] = useState({});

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
    // A sign-in kept in this tab reads the identity check at once; otherwise it waits for the button.
    const kept = JSON.parse(sessionStorage.getItem(`nila.invest.sep10.${a}`) || "null");
    if (kept && kept.exp * 1000 > Date.now() + 60_000) { setToken(kept.token); setKyc(await getInvestor(kept.token)); }
  });
  const doSignIn = () => act(async () => { const t = await signIn(who); setToken(t); setKyc(await getInvestor(t)); });
  const idMissing = ID_FIELDS.filter(([k]) => kyc?.fields?.[k]);
  const canSendId = idMissing.length > 0 && idMissing.every(([k]) => (idForm[k] || "").trim());
  const doSendId = () => act(async () => {
    setKyc(await putInvestor(token, Object.fromEntries(idMissing.map(([k]) => [k, idForm[k].trim()]))));
    setIdForm({});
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
    setInvest("");
    await refresh();
  });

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

        {/* 2 · Identity check (texts approved 8 Dec) */}
        <section style={box}>
          <h2 style={h2}>2 · Identity check</h2>
          <p style={{ color: quiet, fontSize: 14 }}>
            The trust accepts an investor after an identity check. Your details go to the trust&apos;s anchor
            (anchor.nila.land) and stay there. Only a fingerprint of the record goes on chain.
          </p>
          {st?.accepted ? <p>Accepted. You can invest.</p>
            : !who ? null
              : !kyc ? <button type="button" style={btn(!busy)} disabled={busy} onClick={doSignIn}>Sign in with your Stellar wallet</button>
                : kyc.status === "REJECTED" ? <p>Not accepted: {kyc.message || "—"}. Write to info@nila.land.</p>
                  : idMissing.length ? (
                    <>
                      {kyc.message && <p style={{ color: accent }}>{kyc.message}</p>}
                      {idMissing.map(([k, label, type]) => (
                        <label key={k} style={{ color: quiet, fontSize: 14, display: "block", marginTop: 12 }}>
                          {label}
                          <input type={type} value={idForm[k] || ""} onChange={(e) => setIdForm({ ...idForm, [k]: e.target.value })} style={field} />
                        </label>
                      ))}
                      <button type="button" disabled={busy || !canSendId} style={btn(!busy && canSendId)} onClick={doSendId}>Send for review</button>
                    </>
                  )
                    : <p>Sent. The trust checks your details, usually within two working days.</p>}
        </section>

        {/* 3 · Move USDC to Stellar */}
        <section style={box}>
          <h2 style={h2}>3 · Move USDC to Stellar</h2>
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

        {/* 4 · Invest in the guarantee pool */}
        <section style={box}>
          <h2 style={h2}>4 · Invest in the guarantee pool</h2>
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
