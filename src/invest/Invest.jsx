// nila.land/invest (executive decision 7 Dec; texts approved 7 Dec): USDC from Polygon to the investor's own Stellar
// account by CCTP, then into the senior guarantee pool, all in the browser with the investor's own wallets. Unlisted
// until linked; Meet the unions' "Invest in this mix" opens it. No per-union split (dropped 8 Dec): one pool, one share price.
// The burn hash stays in the link (?burn=0x…), so a closed tab carries on at "Receive on Stellar".
// Texts marked NEW were approved 7 Dec; the identity check's 8 Dec.
import { useEffect, useRef, useState } from "react";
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
import { CHAINS, addTrustline, attestation, burn, connectEvm, hasTrustline, receive, receiveRelayed, tooLarge, usdc6, disconnectEvm } from "./cctp";
import { getInvestor, putInvestor, signIn } from "./kyc";

// The identity check (texts approved 8 Dec): SEP-9 names as the anchor stores them.
// The anchor asks two things (8 Dec): the name, and the country she lives in (offshore unless India).
// Every ISO 3166-1 alpha-2 code, named in English by the browser, sorted by name; the anchor takes the code.
const CODES = ("AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC " +
  "CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH " +
  "GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA " +
  "LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP " +
  "NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX " +
  "SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW").split(" ");
const COUNTRIES = (() => {
  const dn = new Intl.DisplayNames(["en"], { type: "region" });
  return CODES.map((c) => [c, dn.of(c)]).sort((a, b) => a[1].localeCompare(b[1]));
})();

const ID_FIELDS = [
  ["first_name", "Full name as on your passport", "text"],
  ["address_country_code", "Country you live in", "country"],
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

function setLink(burnHash, from) {
  const q = new URLSearchParams(location.search);
  if (burnHash) { q.set("burn", burnHash); q.set("from", from); } else { q.delete("burn"); q.delete("from"); }
  history.replaceState(null, "", `${location.pathname}?${q}`);
}

const note = { color: quiet, fontSize: 14, margin: "8px 0 0" };

/** The wallet line while an action waits, or its error, shown in the step it belongs to. */
function Status({ busy, step, err }) {
  // A callout chip (8 Dec): yellow with a pulsing dot while the wallet is asked, red for an error.
  const chip = { display: "inline-flex", alignItems: "center", gap: 8, marginTop: 12, padding: "8px 14px", borderRadius: 9999,
                 fontSize: 13, fontWeight: 600, lineHeight: 1.3 };
  if (busy) {
    return (
      <span style={{ ...chip, background: "rgba(212,207,90,0.12)", border: "1px solid rgba(212,207,90,0.35)", color: accent }}>
        <span style={{ width: 8, height: 8, borderRadius: 9999, background: accent, flexShrink: 0, animation: "nilaPulse 1.4s ease-in-out infinite" }} />
        {step === "approve" ? "Allow the USDC in your EVM wallet…" : step === "burn" ? "Confirm the send in your EVM wallet…"
          : step === "fund" ? "Confirm 3 XLM to a one-time key that sends the receive for you; the XLM comes back after…"
          : step === "relay" ? "The one-time key sends the receive…" : step === "merge" ? "The XLM goes back to your account…" : "Confirm in your wallet…"}
        <style>{"@keyframes nilaPulse{0%,100%{opacity:.3}50%{opacity:1}}"}</style>
      </span>
    );
  }
  return err ? (
    <span style={{ ...chip, borderRadius: 14, background: "rgba(229,115,92,0.12)", border: "1px solid rgba(229,115,92,0.35)", color: "#E5735C" }}>{err}</span>
  ) : null;
}
/** The injected EVM wallet's name, from the flags wallets set on window.ethereum. */
const evmWalletName = () => {
  const e = window.ethereum || {};
  return e.isRabby ? "Rabby" : e.isCoinbaseWallet ? "Coinbase Wallet" : e.isBraveWallet ? "Brave Wallet" : e.isMetaMask ? "MetaMask" : "EVM wallet";
};
// 8 Dec: while Circle confirms a burn, a ring fills over the chain's usual wait with the time since the send inside.
const keptStart = (h) => { try { return Number(localStorage.getItem(`nila.burn.${h}`)) || null; } catch { return null; } };
/** When the burn was sent: kept at the send; else read from its block through the EVM wallet (a send made before
 *  this page kept it, or on another browser); else now. */
function useBurnStart(h) {
  const [at, setAt] = useState(() => keptStart(h));
  useEffect(() => {
    if (!h || at) return;
    let stop = false;
    (async () => {
      let t = null;
      try {
        const rc = await window.ethereum?.request({ method: "eth_getTransactionReceipt", params: [h] });
        const bl = rc && await window.ethereum.request({ method: "eth_getBlockByNumber", params: [rc.blockNumber, false] });
        if (bl?.timestamp) t = Number(bl.timestamp) * 1000;
      } catch { /* not on that chain */ }
      t ||= Date.now();
      try { localStorage.setItem(`nila.burn.${h}`, String(t)); } catch { /* kept for this view only */ }
      if (!stop) setAt(t);
    })();
    return () => { stop = true; };
  }, [h, at]);
  return at || Date.now();
}
function Waiting({ burn: burnTx, from, wait = 20, onReceive, onLedger, busy, amount }) {
  const since = useBurnStart(burnTx);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, now - since);
  // 8 Dec: one ring across the step: its yellow path walks round as the 20 minutes pass; inside, the time since the
  // send, which becomes the Receive button once Circle confirms (the ring then full).
  // The path follows the time, also once confirmed; it stops short of closing so its rounded ends stay apart.
  const f = Math.min(0.97, ms / (wait * 60_000));
  const D = 290, W = 10, r = (D - W) / 2, c = 2 * Math.PI * r;
  const mm = Math.floor(ms / 60_000), ss = Math.floor((ms % 60_000) / 1000);
  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginTop: 16 }}>
      <div style={{ position: "relative", width: D, height: D }}>
        <svg width={D} height={D} viewBox={`0 0 ${D} ${D}`} style={{ position: "absolute", inset: 0 }} aria-hidden="true">
          <circle cx={D / 2} cy={D / 2} r={r} fill="none" stroke={line} strokeWidth={W} />
          <circle cx={D / 2} cy={D / 2} r={r} fill="none" stroke={accent} strokeWidth={W} strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform={`rotate(-90 ${D / 2} ${D / 2})`} style={{ transition: "stroke-dashoffset 1s linear" }} />
        </svg>
        <div style={{ position: "absolute", inset: 40, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, textAlign: "center" }}>
          {onReceive ? (<>
            <button type="button" disabled={busy} onClick={onReceive} style={{ ...btn(!busy), width: "auto", marginTop: 0, padding: "0 22px" }}>{amount != null ? `Receive ${usdc6(amount)} USDC` : "Receive"}</button>
            <span style={{ fontSize: 13, color: quiet, lineHeight: 1.45 }}>Circle confirmed the transfer. Receive it in your Stellar account: your wallet signs, which costs a little XLM.</span>
            <button type="button" disabled={busy} onClick={onLedger} style={{ ...link, marginTop: 0, fontSize: 12 }}>With a Ledger</button>
          </>) : (<>
            <span style={{ fontSize: 34, fontWeight: 600, color: ink, fontVariantNumeric: "tabular-nums" }} aria-label={`${mm} minutes ${ss} seconds since the send`}>{mm}:{String(ss).padStart(2, "0")}</span>
            <span style={{ fontSize: 13, color: quiet, lineHeight: 1.45 }}>Sent from {from}. Circle confirms the transfer, usually within {wait === 1 ? "a minute" : `${wait} minutes`}.</span>
          </>)}
        </div>
      </div>
    </div>
  );
}

/** A burst of confetti over the page for about three seconds (8 Dec: the USDC arrived). */
function Confetti() {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, cx = cv.getContext("2d");
    const W = (cv.width = window.innerWidth), H = (cv.height = window.innerHeight);
    const colours = [accent, "#F1F5F9", "#5EC27A", "#E5735C", "#6AA9F5"];
    const bits = Array.from({ length: 160 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
      w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: colours[Math.floor(Math.random() * colours.length)],
    }));
    let raf, t0 = performance.now();
    const draw = (t) => {
      cx.clearRect(0, 0, W, H);
      const fade = Math.max(0, 1 - (t - t0) / 3000);
      for (const b of bits) {
        b.vy += 0.35; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.a += b.va;
        cx.save(); cx.globalAlpha = fade; cx.translate(b.x, b.y); cx.rotate(b.a); cx.fillStyle = b.c; cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); cx.restore();
      }
      if (fade > 0) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} aria-hidden="true" style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 1000 }} />;
}

const link = { display: "block", marginTop: 10, padding: 0, border: 0, background: "none", color: quiet, fontSize: 14, fontFamily: "inherit", textDecoration: "underline", cursor: "pointer" };

/** One step of the invest stepper: done = one line with a check and its result (and `after`, a link under it),
 *  open = its content, next = its title only, dimmed. */
function Step({ n, title, state, done, tag, after, onPick, status, compact, children }) {
  const dot = { width: 22, height: 22, borderRadius: 9999, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, fontWeight: 700 };
  const head = (
    <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 24 }}>
      <span style={{ ...dot, ...(state === "done" ? { background: accent, color: "#121212" } : state === "open" ? { border: `1px solid ${accent}`, color: accent } : state === "folded" ? { border: `1px solid ${accent}`, color: accent } : { border: "1px solid #334155", color: "#475569" }) }}>
        {state === "done" ? "✓" : n}
      </span>
      <span style={{ ...h2, margin: 0, flex: 1, color: state === "next" ? "#475569" : state === "done" ? quiet : ink }}>{title}</span>
      {state === "done" && done ? <span style={{ fontSize: 14, color: ink }}>{done}</span>
        : tag && state === "open" ? <span style={{ fontSize: 14, color: ink }}>{tag}</span> : null}
    </div>
  );
  return (
    <section style={{ ...boxOf(compact), paddingBottom: compact ? 0 : undefined }}>
      {onPick ? <button type="button" onClick={onPick} style={{ all: "unset", display: "block", width: "100%", cursor: "pointer" }}>{head}</button> : head}
      {state === "done" && after && <div style={{ paddingLeft: 32 }}>{after}</div>}
      {state === "open" && <div style={{ paddingLeft: 32, animation: "nilaUnfold 350ms cubic-bezier(.2,.7,.2,1) both" }}>{children}</div>}
      {status && <div style={{ paddingLeft: 32 }}>{status}</div>}
    </section>
  );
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
  // The EVM chain the USDC comes from (8 Dec: any CCTP chain); a burn link names its own.
  const [chain, setChain] = useState(() => { const f = new URLSearchParams(location.search).get("from"); return CHAINS[f] ? f : "polygon"; });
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
      try { const a = await attestation(burnHash, chain); if (stop) return; if (a) { setAtt(a); return; } } catch { /* retry */ }
      if (!stop) setTimeout(tick, 10_000);
    };
    tick();
    return () => { stop = true; };
  }, [burnHash, att, arrived, chain]);

  // `at`: the step the action belongs to; its wallet line and any error show in that step (8 Dec).
  const [at_, setAt] = useState(0);
  const act = async (fn, n = 0) => {
    setBusy(true); setErr(""); setAt(n);
    try { await fn(); } catch (e) { setErr(e?.shortMessage || e?.message || String(e)); }
    setBusy(false); setStep("");
  };
  const refresh = (a = who) => { walletChanged(); return load(a).then(setSt); };   // the header pill reads again too

  const doEvm = () => act(async () => setEvm(await connectEvm(chain)), 2);
  // 8 Dec: follow the account selected in MetaMask: a switch reads the new account; none left = not connected.
  useEffect(() => {
    const eth = window.ethereum;
    if (!evm || !eth?.on) return undefined;
    const on = (accs) => { if (!accs?.length) setEvm(null); else if (accs[0].toLowerCase() !== evm.address.toLowerCase()) connectEvm(evm.chain).then(setEvm, () => setEvm(null)); };
    eth.on("accountsChanged", on);
    return () => eth.removeListener?.("accountsChanged", on);
  }, [evm]);
  const pickChain = (k) => { setChain(k); setAmount(""); if (evm) act(async () => setEvm(await connectEvm(k)), 2); };
  const doStellar = () => act(async () => { await wallet.connect(); }, 1);
  // Whenever the account changes (here or in the header): its trustline, the pool, and a sign-in kept in this tab.
  useEffect(() => {
    setToken(null); setKyc(null); setSt(null);
    if (!who) return;
    // Reads only: no busy line (it said "Confirm in your wallet…" while nothing asked the wallet).
    (async () => {
      try {
        setTrust(await hasTrustline(who));
        await refresh(who);
        const kept = JSON.parse(sessionStorage.getItem(`nila.invest.sep10.${who}`) || "null");
        if (kept && kept.exp * 1000 > Date.now() + 60_000) { setToken(kept.token); setKyc(await getInvestor(kept.token)); }
      } catch (e) { setAt(1); setErr(e?.message || String(e)); }
    })();
  }, [who]); // eslint-disable-line react-hooks/exhaustive-deps
  // 8 Dec: while the check waits (on the anchor or on chain), read both again when the page comes back into view.
  useEffect(() => {
    if (!who || st?.accepted) return undefined;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      try { await refresh(who); if (token) setKyc(await getInvestor(token)); } catch { /* next time */ }
    };
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => { window.removeEventListener("focus", look); document.removeEventListener("visibilitychange", look); };
  }, [who, token, st?.accepted]); // eslint-disable-line react-hooks/exhaustive-deps
  const doSignIn = () => act(async () => { const t = await signIn(who); setToken(t); setKyc(await getInvestor(t)); }, 3);
  const idMissing = ID_FIELDS.filter(([k]) => kyc?.fields?.[k]);
  const canSendId = idMissing.length > 0 && idMissing.every(([k]) => (idForm[k] || "").trim());
  const doSendId = () => act(async () => {
    setKyc(await putInvestor(token, Object.fromEntries(idMissing.map(([k]) => [k, idForm[k].trim()]))));
    setIdForm({});
  }, 3);
  const units6 = (() => { try { return BigInt(Math.round(Number(amount) * 1e6)); } catch { return 0n; } })();
  const canBurn = evm && who && trust === true && !burnHash && units6 > 0n && units6 <= evm.balance;
  const doBurn = () => act(async () => {
    const h = await burn(units6, who, setStep, chain);
    try { localStorage.setItem(`nila.burn.${h}`, String(Date.now())); } catch { /* the ring starts at reload */ }
    setBurnHash(h); setLink(h, chain);
  }, 2);
  const doReceive = () => act(async () => {
    // A Ledger cannot sign the receive (too large): a one-time key on this page sends it (receiveRelayed).
    try { await receive(who, att); } catch (e) { if (!tooLarge(e)) throw e; await receiveRelayed(who, att, burnHash, setStep); }
    landed(att.amount);
    await refresh();
  }, 2);
  const doReceiveLedger = () => act(async () => {
    await receiveRelayed(who, att, burnHash, setStep);
    landed(att.amount);
    await refresh();
  }, 2);
  // 8 Dec: the USDC is in: confetti, then step 2 folds (done, with the balance) and step 3 opens.
  const [party, setParty] = useState(false);
  const landed = (amount) => {
    setArrived(amount); setLink(null); setParty(true);
    setTimeout(() => { setBurnHash(null); setAtt(null); setEvm(null); setEvmAsked(false); setArrived(null); setParty(false); setPicked(null); }, 3200);
  };
  const doTrust = () => act(async () => { await addTrustline(who); setTrust(await hasTrustline(who)); }, 2);

  const unitsIn = (() => { try { return BigInt(Math.round(Number(invest) * Number(UNIT))); } catch { return 0n; } })();
  const canInvest = st?.accepted && unitsIn > 0n && unitsIn <= st.balance;
  const doInvest = () => act(async () => {
    await send(who, "deposit", [addr(who), i128(unitsIn)]);
    setInvest("");
    await refresh();
  }, 4);

  // Going back (8 Dec): a tap on a step reached before opens it; the step at hand folds until it is tapped again.
  // USDC in her Stellar account from the header's read (st only exists once she is accepted).
  const stellarUsdc = wallet.view?.balance ?? null;
  const noUsdc = !!who && (trust === false || (trust === true && stellarUsdc === 0n)) && !arrived;
  const bridging = !!(evmAsked || evm || burnHash);
  const usdcStep = !who ? "next" : trust === "unopened" ? "folded" : bridging || noUsdc ? "open" : "done";
  const [picked, setPicked] = useState(null);
  useEffect(() => { setPicked(null); }, [who, st?.accepted, trust]);
  const at = (n, state, onOpen) => {
    const reached = state !== "next";
    const shown = picked == null ? state : picked === n ? "open" : state === "open" ? "folded" : state;
    return { state: shown, onPick: reached && shown !== "open" ? () => { setPicked(n); onOpen?.(); } : picked === n ? () => setPicked(null) : null };
  };

  return (
    <div style={{ color: ink, fontSize: 16, lineHeight: 1.5 }}>
        <style>{"@keyframes nilaUnfold{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}"}</style>
        {/* A stepper (8 Dec): a step done folds to one line with its result, the step at hand is open, the next ones
            show their title only. */}
        <Step n={1} status={at_ === 1 && <Status busy={busy} step={step} err={err} />} title="Your Stellar wallet" {...at(1, who ? "done" : "open")} done={who && `${wallet.name ? `${wallet.name} · ` : ""}${short(who)}`} compact={compact}>
          {/* Connected (a tap back on step 1): the account and Disconnect only. */}
          {who ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 8 }}>
              <button type="button" title="Connect another account" disabled={busy} onClick={() => act(() => wallet.connect(), 1)}
                style={{ ...link, marginTop: 0, color: ink, textDecoration: "none" }}>{wallet.name || "Stellar"}: {short(who)}</button>
            </div>
          ) : (<>
          {/* Step 1 (8 Dec, executive): connect a Stellar wallet, or let the trust sponsor one. Sponsored = MetaMask makes
              the Stellar account from its own recovery phrase (EVM connected with it), the trust opens it at the identity
              accept; or she opens one herself and connects it here. */}
          {/* The wallet is always hers: MetaMask makes the Stellar account from its own recovery phrase; the trust only
              pays the account's opening XLM at the identity accept (8 Dec). */}
          <button type="button" style={btn(!busy)} disabled={busy} onClick={doStellar}>Connect Stellar wallet</button>
          <button type="button" style={btnSide(!busy)} disabled={busy}
                  onClick={() => act(async () => { if (!evm) setEvm(await connectEvm(chain)); await wallet.connectWith("metamask"); }, 1)}>
            Create a Stellar wallet on MetaMask
          </button>
          <p style={{ ...note, textAlign: "center" }}>
            Nila trust pays its setup. Or{" "}
            <a href="https://www.freighter.app" target="_blank" rel="noreferrer" style={{ color: quiet, textDecoration: "underline" }}>open one yourself</a>.
          </p>
          </>)}
        </Step>

        {/* USDC onto Stellar: the trustline once; from an Ethereum wallet only on request (8 Dec). */}
        <Step n={2} status={at_ === 2 && <Status busy={busy} step={step} err={err} />} title="Move USDC to Stellar" {...at(2, usdcStep, () => setEvmAsked(true))}
              tag={evm && <button type="button" title="Connect another account" disabled={busy} onClick={() => act(async () => { await disconnectEvm(); setEvm(await connectEvm(chain)); }, 2)}
                style={{ ...link, marginTop: 0, color: ink, textDecoration: "none" }}>{evmWalletName()}: {short(evm.address)}</button>}
              done={stellarUsdc != null && `${usdc(stellarUsdc)} USDC`} compact={compact}
              after={<button type="button" onClick={() => setEvmAsked(true)} style={{ ...link, marginTop: 6 }}>
                       I have USDC in an Ethereum wallet
                     </button>}>
          {trust === "unopened" && (
            <p style={{ ...note, display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: 9999, background: accent, flexShrink: 0, animation: "nilaPulse 1.4s ease-in-out infinite" }} />
              {kyc?.status === "ACCEPTED" ? "The trust is opening your Stellar account…" : "The trust opens your Stellar account once your identity check is accepted."}
            </p>
          )}
          {trust === false && (
            <>
              <p style={note}>Your Stellar account does not hold USDC yet. Add it once, then send.</p>
              <button type="button" style={btn(!busy)} disabled={busy} onClick={doTrust}>Add USDC to my Stellar account</button>
            </>
          )}
          {/* No USDC on Stellar yet: straight to the EVM wallet and Circle's bridge (CCTP). */}
          {trust === true && (bridging || noUsdc) && (
            <>
              {!burnHash && !arrived && (
              <>
              {/* From which chain (the wallet switches to it); a tap on the balance fills the amount. */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
                {Object.entries(CHAINS).map(([k, c]) => (
                  <button key={k} type="button" disabled={busy} onClick={() => pickChain(k)}
                          style={{ height: 28, padding: "0 12px", borderRadius: 9999, fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer",
                                   border: `1px solid ${k === chain ? accent : line}`, background: k === chain ? accent : "transparent", color: k === chain ? "#121212" : quiet }}>
                    {c.name}
                  </button>
                ))}
              </div>
              </>
              )}
              {!evm && <button type="button" style={btnSide(!busy)} disabled={busy} onClick={doEvm}>Connect EVM wallet</button>}
              {evm && !burnHash && !arrived && (
                <>
                  <label style={{ color: quiet, fontSize: 14, display: "block", marginTop: 12 }}>
                    USDC (<button type="button" onClick={() => setAmount((Number(evm.balance) / 1e6).toString())}
                                  style={{ ...link, display: "inline", marginTop: 0, fontSize: 14 }}>{usdc6(evm.balance)}</button> on {CHAINS[evm.chain].name})
                    <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} style={field} />
                  </label>
                  <button type="button" disabled={busy || !canBurn} style={btn(!busy && canBurn)} onClick={doBurn}>Send from {CHAINS[chain].name}</button>
                </>
              )}
              <p style={note}>Your USDC moves from {CHAINS[chain].name} to your own Stellar account by Circle&apos;s CCTP. Nila never holds it on the way.</p>
              {burnHash && !arrived && <Waiting burn={burnHash} from={CHAINS[chain].name} wait={CHAINS[chain].wait} busy={busy || !who} onReceive={att ? doReceive : null} onLedger={doReceiveLedger} amount={att?.amount} />}
              {arrived && <p style={{ fontSize: 16, fontWeight: 600, color: accent, textAlign: "center", marginTop: 16 }}>{usdc6(arrived)} USDC arrived in your Stellar account</p>}
              {party && <Confetti />}
            </>
          )}
        </Step>

        {/* Texts approved 8 Dec */}
        <Step n={3} status={at_ === 3 && <Status busy={busy} step={step} err={err} />} title="Identity check" {...at(3, st?.accepted ? "done" : !who ? "next" : usdcStep === "open" ? "folded" : "open")} done="Accepted" compact={compact}>
          <p style={note}>
            The trust accepts an investor after an identity check. Your details go to the trust&apos;s anchor
            and stay there. Only a fingerprint of the record goes on chain.
          </p>
          {!kyc ? <button type="button" style={btn(!busy)} disabled={busy} onClick={doSignIn}>Sign in</button>
            : kyc.status === "REJECTED" ? <p>Not accepted: {kyc.message || "—"}. Write to info@nila.land.</p>
              : idMissing.length ? (
                <>
                  {kyc.message && <p style={{ color: accent }}>{kyc.message}</p>}
                  {idMissing.map(([k, label, type]) => (
                    <label key={k} style={{ color: quiet, fontSize: 14, display: "block", marginTop: 12 }}>
                      {label}
                      {type === "country" ? (
                        <select value={idForm[k] || ""} onChange={(e) => setIdForm({ ...idForm, [k]: e.target.value })} style={{ ...field, appearance: "auto" }}>
                          <option value="" disabled>—</option>
                          {COUNTRIES.map(([c, name]) => <option key={c} value={c}>{name}</option>)}
                        </select>
                      ) : (
                        <input type={type} value={idForm[k] || ""} onChange={(e) => setIdForm({ ...idForm, [k]: e.target.value })} style={field} />
                      )}
                    </label>
                  ))}
                  <button type="button" disabled={busy || !canSendId} style={btn(!busy && canSendId)} onClick={doSendId}>Send for review</button>
                </>
              )
                : (/* 8 Dec: the wait as a chip, as the wallet line */
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 12, padding: "8px 14px", borderRadius: 9999, fontSize: 13, fontWeight: 600, lineHeight: 1.3,
                    background: "rgba(212,207,90,0.12)", border: "1px solid rgba(212,207,90,0.35)", color: accent }}>
                    <span style={{ width: 8, height: 8, borderRadius: 9999, background: accent, flexShrink: 0, animation: "nilaPulse 1.4s ease-in-out infinite" }} />
                    {kyc.status === "ACCEPTED"
                      ? "Accepted. Your investment opens once the trust's signers add you on Stellar."
                      : "Sent. The trust checks your details, usually within two working days."}
                    <style>{"@keyframes nilaPulse{0%,100%{opacity:.3}50%{opacity:1}}"}</style>
                  </span>)}
          {/* Pending until the trust accepts the identity check and opens the account with its first XLM. */}
          {trust === "unopened" && (
            <p style={{ ...note, display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: 9999, background: accent, flexShrink: 0, animation: "nilaPulse 1.4s ease-in-out infinite" }} />
              {kyc?.status === "ACCEPTED" ? "The trust is opening your Stellar account…" : "The trust opens your Stellar account once your identity check is accepted."}
              <style>{"@keyframes nilaPulse{0%,100%{opacity:.3}50%{opacity:1}}"}</style>
            </p>
          )}
        </Step>

        <Step n={4} status={at_ === 4 && <Status busy={busy} step={step} err={err} />} title="Invest in the guarantee pool" {...at(4, st?.accepted && trust === true ? "open" : "next")} compact={compact}>
          {st && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span style={{ color: quiet }}>Your investment</span><b>{usdc(st.value)} USDC</b></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginTop: 4 }}><span style={{ color: quiet }}>Room in the pool</span><b>{usdc(st.room)} USDC</b></div>
              <label style={{ color: quiet, fontSize: 14, display: "block", marginTop: 12 }}>
                USDC ({usdc(st.balance)} in your Stellar account)
                <input type="number" min="0" step="0.01" value={invest} onChange={(e) => setInvest(e.target.value)} style={field} />
              </label>
              <button type="button" disabled={busy || !canInvest} style={btn(!busy && canInvest)} onClick={doInvest}>Invest</button>
            </>
          )}
          {!compact && (
            <p style={note}>
              The guarantee pool covers the voucher part of a default and earns the guarantee fees on every voucher. To
              take money out, ask 14 days ahead.
            </p>
          )}
        </Step>

        {/* NEW: the wallet steps while a call is on its way. */}
        {/* An action without a step (none today) keeps its line here. */}
        {at_ === 0 && <Status busy={busy} step={step} err={err} />}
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
