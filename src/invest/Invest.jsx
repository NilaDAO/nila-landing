// nila.land/invest (executive decision 7 Dec; texts approved 7 Dec): USDC from Polygon to the investor's own Stellar
// account by CCTP, then into the senior guarantee pool, all in the browser with the investor's own wallets. Unlisted
// until linked; Meet the unions' "Invest in this mix" opens it. No per-union split (dropped 8 Dec): one pool, one share price.
// The burn hash stays in the link (?burn=0x…), so a closed tab carries on at "Receive on Stellar".
// Texts marked NEW were approved 7 Dec; the identity check's 8 Dec.
import { useEffect, useState } from "react";
import "../w1/w1.css";
import { W1Ctx } from "../w1/ctx.js";
import PageNav from "../w1/PageNav.jsx";
import MobileMenu from "../w1/MobileMenu.jsx";
import DFooter from "../w1/desktop/DFooter.jsx";
import MFooter from "../w1/mobile/MFooter.jsx";
import ComingSoonChip from "../w1/ComingSoonChip.jsx";
import { useIsMobile, useComingSoon, homeHref } from "../w1/util.js";
import { useStellarWallet, walletChanged } from "../w1/wallet.js";
import { UNIT, addr, i128, load, send, usdc } from "../senior/chain";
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

// The W1 look of the other nila.land pages (Meet the unions, w1.css tokens): Inter, the same sizes and colours.
const ink = "#F1F5F9", quiet = "#94A3B8", line = "#1F2733", accent = "#D4CF5A";
const boxOf = (compact) => (compact ? { borderTop: `1px solid ${line}`, paddingTop: 16, marginTop: 16 } : box);
const box = { border: `1px solid ${line}`, borderRadius: 24, background: "#121212", padding: 24, marginTop: 16,
  boxShadow: "0 12px 10px 0 rgba(0,0,0,0.15), 0 5px 12px 2px rgba(0,0,0,0.06)" };
const btn = (on = true) => ({
  width: "100%", height: 40, padding: "0 16px", marginTop: 12, borderRadius: 12, border: 0, fontSize: 14, fontWeight: 700,
  fontFamily: "inherit", background: on ? accent : line, color: on ? "#121212" : quiet, cursor: on ? "pointer" : "default",
});
const btnSide = (on = true) => ({ ...btn(on), background: "transparent", border: `1px solid ${line}`, color: on ? ink : quiet });
const field = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 6, height: 44, padding: "0 12px", borderRadius: 12,
  border: `1px solid ${line}`, background: "#0A0A0A", color: ink, fontSize: 16, fontFamily: "inherit", colorScheme: "dark" };
const h2 = { fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "#94A3B8", margin: "0 0 4px" };   // a segment title as on the home page
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function setLink(burnHash) {
  const q = new URLSearchParams(location.search);
  if (burnHash) q.set("burn", burnHash); else q.delete("burn");
  history.replaceState(null, "", `${location.pathname}?${q}`);
}

/** The four steps: wallets, identity check, USDC to Stellar, the deposit. `compact`: inside the pool card on /unions
 *  (8 Dec), the steps divided by lines instead of cards of their own. */
export function InvestFlow({ compact = false }) {
  const [evm, setEvm] = useState(null);            // { address, balance }
  const wallet = useStellarWallet();               // the Stellar account, shared with the header (w1/wallet.js)
  const who = wallet.who;
  const [trust, setTrust] = useState(true);
  const [evmAsked, setEvmAsked] = useState(false);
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
  const refresh = (a = who) => { walletChanged(); return load(a).then(setSt); };   // the header pill reads again too

  const showMove = !!(evm || burnHash || arrived);
  const doEvm = () => act(async () => setEvm(await connectEvm()));
  const doStellar = () => act(async () => { await wallet.connect(); });
  // Whenever the account changes (here or in the header): its trustline, the pool, and a sign-in kept in this tab.
  useEffect(() => {
    setToken(null); setKyc(null); setSt(null);
    if (!who) return;
    act(async () => {
      setTrust(await hasTrustline(who));
      await refresh(who);
      const kept = JSON.parse(sessionStorage.getItem(`nila.invest.sep10.${who}`) || "null");
      if (kept && kept.exp * 1000 > Date.now() + 60_000) { setToken(kept.token); setKyc(await getInvestor(kept.token)); }
    });
  }, [who]); // eslint-disable-line react-hooks/exhaustive-deps
  const doSignIn = () => act(async () => { const t = await signIn(who); setToken(t); setKyc(await getInvestor(t)); });
  const idMissing = ID_FIELDS.filter(([k]) => kyc?.fields?.[k]);
  const canSendId = idMissing.length > 0 && idMissing.every(([k]) => (idForm[k] || "").trim());
  const doSendId = () => act(async () => {
    setKyc(await putInvestor(token, Object.fromEntries(idMissing.map(([k]) => [k, idForm[k].trim()]))));
    setIdForm({});
  });
  const units6 = (() => { try { return BigInt(Math.round(Number(amount) * 1e6)); } catch { return 0n; } })();
  const canBurn = evm && who && trust === true && !burnHash && units6 > 0n && units6 <= evm.balance;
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
    <div style={{ color: ink, fontSize: 16, lineHeight: 1.5 }}>
        {/* 1 · Your wallets */}
        <section style={boxOf(compact)}>
          <h2 style={h2}>1 · Your wallets</h2>
          {/* Stellar is the one that counts; an EVM wallet only to bring USDC from Polygon (8 Dec: optional). */}
          {who
            ? <p style={{ margin: "8px 0 0" }}>Stellar: {short(who)}</p>
            : <button type="button" style={btn(!busy)} disabled={busy} onClick={doStellar}>Connect Stellar wallet</button>}
          {/* The EVM side opens only on request (8 Dec): most investors may hold USDC on Stellar already. */}
          {evm
            ? <p style={{ margin: "8px 0 0" }}>EVM: {short(evm.address)} · {usdc6(evm.balance)} USDC on Polygon</p>
            : !evmAsked
              ? <button type="button" onClick={() => setEvmAsked(true)}
                        style={{ marginTop: 12, padding: 0, border: 0, background: "none", color: quiet, fontSize: 14, fontFamily: "inherit", textDecoration: "underline", cursor: "pointer" }}>
                  I have USDC in an Ethereum wallet
                </button>
              : <>
                  <button type="button" style={btnSide(!busy)} disabled={busy} onClick={doEvm}>Connect EVM wallet</button>
                  {/* An Ethereum user rarely has a Stellar wallet: MetaMask makes one from the same recovery phrase. */}
                  {!who && <button type="button" style={btnSide(!busy)} disabled={busy} onClick={() => act(() => wallet.connectWith("metamask"))}>Use MetaMask for Stellar</button>}
                </>}
          {(evmAsked || evm) && (
            <p style={{ color: quiet, fontSize: 14 }}>
              Your USDC moves from Polygon to your own Stellar account by Circle&apos;s CCTP. Nila never holds it on the way.
            </p>
          )}
          {/* Pending until the trust accepts the identity check and opens the account with its first XLM. */}
          {who && trust === "unopened" && (
            <p style={{ color: quiet, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: 9999, background: accent, flexShrink: 0, animation: "nilaPulse 1.4s ease-in-out infinite" }} />
              {kyc?.status === "ACCEPTED" ? "The trust is opening your Stellar account…" : "The trust opens your Stellar account once your identity check is accepted."}
              <style>{"@keyframes nilaPulse{0%,100%{opacity:.3}50%{opacity:1}}"}</style>
            </p>
          )}
          {who && trust === false && (
            <>
              {/* NEW: a classic account needs a USDC trustline before Circle's forwarder can pay it. */}
              <p style={{ color: quiet, fontSize: 14 }}>Your Stellar account does not hold USDC yet. Add it once, then send.</p>
              <button type="button" style={btn(!busy)} disabled={busy} onClick={doTrust}>Add USDC to my Stellar account</button>
            </>
          )}
        </section>

        {/* 2 · Identity check (texts approved 8 Dec) */}
        <section style={boxOf(compact)}>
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

        {/* 3 · Move USDC to Stellar: only with an EVM wallet (or a move under way) */}
        {showMove && (
        <section style={boxOf(compact)}>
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
        )}

        {/* 4 · Invest in the guarantee pool */}
        <section style={boxOf(compact)}>
          <h2 style={h2}>{showMove ? 4 : 3} · Invest in the guarantee pool</h2>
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
          {!compact && (
            <p style={{ color: quiet, fontSize: 14 }}>
              The guarantee pool covers the voucher part of a default and earns the guarantee fees on every voucher. To
              take money out, ask 14 days ahead.
            </p>
          )}
        </section>

        {/* NEW: the wallet steps while a call is on its way. */}
        {busy && (
          <p style={{ color: quiet }}>
            {step === "approve" ? "Allow the USDC in your EVM wallet…" : step === "burn" ? "Confirm the send in your EVM wallet…" : "Confirm in your wallet…"}
          </p>
        )}
        {err && <p style={{ color: "#E5735C" }}>{err}</p>}
    </div>
  );
}

/** nila.land/invest: the same steps on a page of their own (links already sent keep working). */
export default function Invest() {
  // The site's frame (nav, menu, footer) as Meet the unions.
  const mobile = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [soon, comingSoon] = useComingSoon();
  const ctx = {
    openUnions: () => { window.location.href = homeHref("/unions"); },
    toggleMenu: () => setMenu((v) => !v),
    closeNews: () => {},
    comingSoon: () => { setMenu(false); comingSoon(); },
    back: null,
  };
  const Footer = mobile ? MFooter : DFooter;
  useEffect(() => {
    document.body.style.background = "#0A0A0A";
    document.title = "Invest · Nila";
  }, []);

  return (
    <W1Ctx.Provider value={ctx}>
    <div className="w1" style={{ background: "#0A0A0A", minHeight: "100vh", overflowX: "hidden" }}>
    <PageNav mobile={mobile} wallet />
    {mobile && menu && <MobileMenu onClose={() => setMenu(false)} />}
    <main style={{ color: ink, fontSize: 16, lineHeight: 1.5, padding: mobile ? "32px 16px 64px" : "48px 16px 96px" }}>
      <div style={{ maxWidth: 520, margin: "0 auto" }}>
        <h1 style={{ margin: 0, fontSize: mobile ? 40 : 64, fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.02em" }}>Invest</h1>
        <InvestFlow />
      </div>
    </main>
    <Footer />
    <ComingSoonChip on={soon} />
    </div>
    </W1Ctx.Provider>
  );
}
