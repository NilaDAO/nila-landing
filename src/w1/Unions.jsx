// Meet the unions in the W1 style: the one senior guarantee pool and the unions it guarantees (executive decision 8 Dec:
// one pool, one share price, no fund or risk choice until per-union pools exist). Every figure comes from the event
// indexer (unionStats.js). Texts approved 8 Dec.
import { Suspense, lazy, useEffect, useState } from "react";
import "./w1.css";
import { W1Ctx } from "./ctx.js";
import PageNav from "./PageNav.jsx";
import MobileMenu from "./MobileMenu.jsx";
import DFooter from "./desktop/DFooter.jsx";
import MFooter from "./mobile/MFooter.jsx";
import ComingSoonChip from "./ComingSoonChip.jsx";
import { useIsMobile, useComingSoon } from "./util.js";
import { useUnionStats } from "./unionStats.js";
import { NO_STELLAR } from "./wallet.js";

// The invest steps open inside the pool card (8 Dec), loaded on the first click (they bring ethers and the wallets).
const InvestFlow = lazy(() => import("../invest/Invest.jsx").then((m) => ({ default: m.InvestFlow })));

const UNIONS = [
  { id: "MO", name: "Mother Theresa Union", place: "Viriyur", founded: "2002", members: 900, photo: "/MthTheresa_banner.jpg",
    stellar: "GCDSPDDG6H343Y3E24DOYJNC6CBSCC6GIPJXF6HED4DLLXKCEKKLXEXW", polygon: "0xf18e4966731bd6d3a56c1eb23da7c708c9c48070",
    women: true,
    story: "A woman-only union that has run a ₹2 crore revolving fund since 2002, aligned to the Archdiocese of Pondicherry and Cuddalore." },
  // St Anthony and Kamadeenu: the old app's union texts (unions/data.js, archived), shortened.
  { id: "ST", name: "St Anthony Union", place: "Irudayampattu", members: 360, photo: "/StAnthony_banner.jpg",
    story: "A farmer-led union of mixed self-help groups, growing mainly sugarcane. It farms together and its families support each other." },
  { id: "KA", name: "Kamadeenu Union", place: "Mozhugampoondi", members: 730, photo: "/Kamadeenu_banner.jpg",
    story: "A community union of mixed self-help groups, growing mainly paddy, with dairy alongside the fields." },
];

const inr = (v) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const muted = "#94A3B8";
const card = { borderRadius: 24, background: "#121212", border: "1px solid #1F2733" };
const label = { fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: muted };

// Hover: the image darkens a little and pans; every card has the same height.
const HOVER = `
.nl-ucard{transition:border-color .2s}
.nl-ucard:hover{border-color:#2A3442}
.nl-ucard .nl-uimg{transition:transform .6s ease, filter .3s ease;filter:brightness(.9)}
.nl-ucard:hover .nl-uimg{transform:scale(1.08) translateX(-3%);filter:brightness(.7)}
`;

// `slim`: while Invest is open the list keeps only the photo, name and place (8 Dec).
function UnionCard({ u, mobile, slim }) {
  const { data } = useUnionStats(u.stellar, u.polygon);
  const facts = !u.stellar ? [] : data ? [
    `${data.agreements} crop agreements since Dec 2025`,
    `${data.titles} land titles`,
    `${inr(data.cashInr + data.polygonInr)} lent`,
    data.crops.slice(0, 3).map(([n]) => n).join(", "),
  ] : [];
  return (
    <article className="nl-ucard" style={{ ...card, overflow: "hidden", display: "flex", flexDirection: mobile ? "column" : "row",
                                           minHeight: mobile ? "auto" : slim ? 88 : 196, transition: "min-height 450ms cubic-bezier(.2,.7,.2,1)" }}>
      <div style={{ width: mobile ? "100%" : slim ? 112 : 176, transition: "width 450ms cubic-bezier(.2,.7,.2,1)", height: mobile ? 120 : "auto", alignSelf: "stretch", position: "relative", flexShrink: 0, overflow: "hidden" }}>
        <div className="nl-uimg" style={{ position: mobile ? "static" : "absolute", inset: 0, width: "100%", height: "100%", background: u.photo ? `url(${u.photo}) center / cover` : "#1F2733" }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, padding: "14px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>{u.name}</span>
            <span style={{ fontSize: 14, color: muted }}>{u.place}{u.founded ? ` · founded ${u.founded}` : ""}{u.members ? ` · ${u.members} ${u.women ? "women " : ""}members` : ""}</span>
          </span>
          <span style={{ height: 28, padding: "0 10px", borderRadius: 9999, flexShrink: 0, fontSize: 12, fontWeight: 700, display: "inline-flex", alignItems: "center",
                         border: "1px solid #1F2733", color: u.stellar ? "#F1F5F9" : muted }}>
            {u.stellar && <span style={{ width: 7, height: 7, borderRadius: 9999, background: "#D4CF5A", marginRight: 6, display: "inline-block", animation: "nlLive 1.8s ease-out infinite" }} />}
            {u.stellar ? "Live on Stellar" : "Joining"}
          </span>
        </div>
        {!slim && u.story && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{u.story}</p>}
        {!slim && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: "auto" }}>
          {facts.map((f) => (
            <span key={f} style={{ height: 24, padding: "0 8px", borderRadius: 9999, border: "1px solid #1F2733", fontSize: 12, color: muted, display: "inline-flex", alignItems: "center" }}>{f}</span>
          ))}
        </div>}
      </div>
    </article>
  );
}

export default function Unions({ onBack }) {
  const mobile = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [soon, comingSoon] = useComingSoon();
  const [investing, setInvesting] = useState(false);
  // The header's connect found MetaMask without a Stellar account: open the steps at the trust's offer.
  useEffect(() => {
    const on = () => setInvesting(true);
    window.addEventListener(NO_STELLAR, on);
    return () => window.removeEventListener(NO_STELLAR, on);
  }, []);
  const ctx = {
    openUnions: () => window.scrollTo({ top: 0, behavior: "smooth" }),
    toggleMenu: () => setMenu((v) => !v),
    closeNews: () => {},
    comingSoon: () => { setMenu(false); comingSoon(); },
    back: onBack || null,
  };
  const Footer = mobile ? MFooter : DFooter;
  return (
    <W1Ctx.Provider value={ctx}>
      <div className="w1" style={{ background: "#0A0A0A", minHeight: "100vh", overflowX: "hidden" }}>
        <div style={{ position: "relative", background: "radial-gradient(ellipse at 80% 0%, #171B22 0%, #0A0A0A 70%)" }}>
          <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.04, backgroundSize: "48px 48px",
                        backgroundImage: "linear-gradient(rgba(255,255,255,0.75) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.75) 1px, transparent 1px)" }} />
          <div style={{ position: "relative" }}>
            <PageNav mobile={mobile} wallet />
            <header style={{ maxWidth: 1248, margin: "0 auto", padding: mobile ? "24px 16px 20px" : "32px 48px 24px", display: "flex", flexDirection: "column", gap: 12 }}>
              <span style={label}>The guarantee pool</span>
              <h1 style={{ margin: 0, fontSize: mobile ? 32 : 44, fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.02em", maxWidth: 760 }}>Back operating farmers’ unions.</h1>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: muted, maxWidth: 680 }}>Your investment backs the services farmers buy on credit, so their providers are paid in full and on time.</p>
            </header>
          </div>
        </div>
        {mobile && menu && <MobileMenu onClose={() => setMenu(false)} />}

        <main style={{ padding: mobile ? "0 16px 64px" : "0 48px 96px" }}>
          {/* Above both columns, so the pool card starts level with the first union. */}
          <h2 style={{ ...label, maxWidth: 1152, margin: "0 auto 12px" }}>The unions it guarantees</h2>
          <div style={{ maxWidth: 1152, margin: "0 auto", display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
            <div style={{ ...(mobile ? { flex: "999 1 600px" } : { flex: "none", width: investing ? "calc(50% - 12px)" : "calc(100% - 344px)", transition: "width 450ms cubic-bezier(.2,.7,.2,1)" }), minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>

              <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <style>{HOVER}</style>
                {UNIONS.map((u) => <UnionCard key={u.id} u={u} mobile={mobile} slim={investing && !mobile} />)}
              </section>
            </div>

            <aside style={{ ...card, ...(mobile ? { flex: "1 1 320px" } : { flex: "none", width: investing ? "calc(50% - 12px)" : 320, transition: "width 450ms cubic-bezier(.2,.7,.2,1)" }), boxSizing: "border-box", minWidth: 0, position: mobile || investing ? "static" : "sticky", top: 24, padding: 24, display: "flex", flexDirection: "column", gap: 16,
                            boxShadow: "0 12px 10px 0 rgba(0,0,0,0.15), 0 5px 12px 2px rgba(0,0,0,0.06)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 24 }}>
                <span style={label}>The pool</span>
                {/* Close the steps: the card and the list go back to their own size. */}
                {investing && (
                  <button type="button" aria-label="Close" onClick={() => setInvesting(false)}
                          style={{ width: 32, height: 32, borderRadius: 9999, border: 0, background: "#1F2733", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F1F5F9" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                )}
              </div>
              {/* Once Invest is open the rows fold into one, so the steps fit (8 Dec). */}
              {investing ? (
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, whiteSpace: "nowrap" }}>
                <span><span style={{ color: muted }}>Target a year </span><b>3–5%</b></span>
                <span><span style={{ color: muted }}>Out </span><b>14 days’ notice</b></span>
              </div>
              ) : (<>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 14 }}><span style={{ color: muted, whiteSpace: "nowrap" }}>What it covers</span><b style={{ textAlign: "right" }}>The senior part of a farmer default</b></div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 14 }}><span style={{ color: muted, whiteSpace: "nowrap" }}>What it earns</span><b style={{ textAlign: "right" }}>A fee on every service provided</b></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span style={{ color: muted }}>Target a year</span><b>3–5%</b></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span style={{ color: muted }}>Out</span><b>14 days’ notice</b></div>
              </>)}
              {investing ? <Suspense fallback={null}><style>{"@keyframes nilaUnfold{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}"}</style><div style={{ animation: "nilaUnfold 450ms cubic-bezier(.2,.7,.2,1) both" }}><InvestFlow compact /></div></Suspense> : <button type="button" onClick={(e) => { setInvesting(true); if (mobile) { const card = e.currentTarget.closest("aside"); setTimeout(() => card?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); } }} style={{ height: 48, borderRadius: 16, background: "#D4CF5A", color: "#121212", fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", border: 0, cursor: "pointer", fontFamily: "inherit" }}>Invest</button>}
            </aside>
          </div>
        </main>
        <Footer />
        <ComingSoonChip on={soon} />
      </div>
    </W1Ctx.Provider>
  );
}
