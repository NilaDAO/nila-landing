// Meet the unions in the W1 style (7 Dec; design canvas "Meet the unions — W1 redesign", Step 1 · Your mix). An
// investor picks a fund (a named mix over the unions) and a risk profile. Every figure
// comes from the event indexer (unionStats.js). The mix only steers where the guarantee goes (senior.set_split,
// executive decision 7 Dec): every share earns and loses alike. Invest opens /senior for now.
// Texts marked NEW wait for the executive's approval.
import { useState } from "react";
import "./w1.css";
import { W1Ctx } from "./ctx.js";
import PageNav from "./PageNav.jsx";
import MobileMenu from "./MobileMenu.jsx";
import DFooter from "./desktop/DFooter.jsx";
import MFooter from "./mobile/MFooter.jsx";
import ComingSoonChip from "./ComingSoonChip.jsx";
import { useIsMobile, useComingSoon, homeHref } from "./util.js";
import { useUnionStats } from "./unionStats.js";

const UNIONS = [
  { id: "MO", name: "Mother Theresa Union", place: "Viriyur", founded: "2002", members: 900, photo: "/MthTheresa_banner.jpg",
    stellar: "GCDSPDDG6H343Y3E24DOYJNC6CBSCC6GIPJXF6HED4DLLXKCEKKLXEXW", polygon: "0xf18e4966731bd6d3a56c1eb23da7c708c9c48070",
    women: true,
    story: "A woman-only union that has run a ₹2 crore revolving fund since 2002, aligned to the Archdiocese of Pondicherry and Cuddalore." },
  // St Anthony and Kamadeenu: the old app's union texts (unions/data.js, archived), shortened.
  { id: "ST", name: "St Anthony Union", place: "Irudayampattu", members: 360, photo: "/StAnthony_banner.jpeg",
    story: "A farmer-led union of mixed self-help groups, growing mainly sugarcane. It farms together and its families support each other." },
  { id: "KA", name: "Kamadeenu Union", place: "Mozhugampoondi", members: 730, photo: "/Kamadeenu_banner.jpeg",
    story: "A community union of mixed self-help groups, growing mainly paddy, with dairy alongside the fields." },
];

// NEW: the fund names and lines.
const FUNDS = [
  { k: "index", name: "Index", line: "Spread your investment equally over all unions." },
  { k: "impact", name: "Impact", line: "Spread your investment over the unions with the most impact." },
  { k: "uncorrelated", name: "Uncorrelated", line: "Spread your investment over unions with different crops, so one bad season weighs less." },
];
const RISKS = [["careful", "Careful", 0.5], ["balanced", "Balanced", 0.7], ["bold", "Bold", 1]];

const inr = (v) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const muted = "#94A3B8";
const card = { borderRadius: 24, background: "#121212", border: "1px solid #1F2733" };
const label = { fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: muted };
const chip = (on) => ({ height: 36, borderRadius: 9999, padding: "0 14px", cursor: "pointer", fontSize: 14, fontWeight: 700,
  border: `1px solid ${on ? "#D4CF5A" : "#1F2733"}`, background: on ? "#D4CF5A" : "transparent", color: on ? "#121212" : "#F1F5F9" });

// Hover: the image darkens a little and pans; every card has the same height.
const HOVER = `
.nl-ucard{transition:border-color .2s}
.nl-ucard:hover{border-color:#2A3442}
.nl-ucard .nl-uimg{transition:transform .6s ease, filter .3s ease;filter:brightness(.9)}
.nl-ucard:hover .nl-uimg{transform:scale(1.08) translateX(-3%);filter:brightness(.7)}
`;

function UnionCard({ u, share, mobile }) {
  const { data } = useUnionStats(u.stellar, u.polygon);
  const facts = !u.stellar ? ["Joining Nila"] : data ? [
    `${data.agreements} crop agreements since Dec 2025`,
    `${data.titles} land titles`,
    `${inr(data.cashInr + data.polygonInr)} lent`,
    data.crops.slice(0, 3).map(([n]) => n).join(", "),
  ] : [];
  return (
    <article className="nl-ucard" style={{ ...card, overflow: "hidden", display: "flex", flexDirection: mobile ? "column" : "row",
                                           height: mobile ? "auto" : 216 }}>
      <div style={{ width: mobile ? "100%" : 220, height: mobile ? 140 : "100%", flexShrink: 0, overflow: "hidden" }}>
        <div className="nl-uimg" style={{ width: "100%", height: "100%", background: u.photo ? `url(${u.photo}) center / cover` : "#1F2733" }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, padding: "18px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 18, fontWeight: 700 }}>{u.name}</span>
            <span style={{ fontSize: 14, color: muted }}>{u.place}{u.founded ? ` · founded ${u.founded}` : ""}{u.members ? ` · ${u.members} ${u.women ? "women " : ""}members` : ""}</span>
          </span>
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <span style={{ fontSize: 22, fontWeight: 700 }}>{Math.round(share * 100)}%</span>
            <span style={{ fontSize: 12, color: muted }}>of your guarantee</span>
          </span>
        </div>
        {u.story && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{u.story}</p>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: "auto" }}>
          {facts.map((f) => (
            <span key={f} style={{ height: 28, padding: "0 10px", borderRadius: 9999, border: "1px solid #1F2733", fontSize: 14, color: muted, display: "inline-flex", alignItems: "center" }}>{f}</span>
          ))}
        </div>
      </div>
    </article>
  );
}

export default function Unions({ onBack }) {
  const mobile = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [soon, comingSoon] = useComingSoon();
  const [fund, setFund] = useState("index");
  const [risk, setRisk] = useState("balanced");
  // Today only unions on Stellar take a share: every fund is the same until a second union joins.
  const live = UNIONS.map((u) => (u.stellar ? 1 : 0));
  const cap = RISKS.find((r) => r[0] === risk)[2];
  const n = live.reduce((a, b) => a + b, 0) || 1;
  let shares = live.map((x) => Math.min(x / n, cap));
  const t = shares.reduce((a, b) => a + b, 0) || 1;
  shares = shares.map((x) => x / t);
  // The link to /invest: the index, or each live union's part in basis points (summing to 10,000).
  const mixParam = (() => {
    if (fund === "index") return "index";
    const on = UNIONS.map((u, j) => [u.stellar, Math.round(shares[j] * 10_000)]).filter(([g, bp]) => g && bp > 0);
    const sum = on.reduce((a, [, bp]) => a + bp, 0);
    if (!on.length) return "index";
    on[0][1] += 10_000 - sum;
    return on.map(([g, bp]) => `${g}:${bp}`).join(",");
  })();
  const colors = ["#D4CF5A", "#D4A634", muted];
  const f = FUNDS.find((x) => x.k === fund);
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
            <PageNav mobile={mobile} />
            <header style={{ maxWidth: 1152, margin: "0 auto", padding: mobile ? "32px 16px 24px" : "48px 48px 32px", display: "flex", flexDirection: "column", gap: 12 }}>
              <span style={label}>Step 1 · Your mix</span>
              {/* NEW */}
              <h1 style={{ margin: 0, fontSize: mobile ? 36 : 48, fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.02em", maxWidth: 760 }}>Earn by guaranteeing agri services.</h1>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: muted, maxWidth: 680 }}>Pick a fund and set your risk. A fund spreads your guarantee over farmers’ unions in Tamil Nadu.</p>
            </header>
          </div>
        </div>
        {mobile && menu && <MobileMenu onClose={() => setMenu(false)} />}

        <main style={{ padding: mobile ? "0 16px 64px" : "0 48px 96px" }}>
          <div style={{ maxWidth: 1152, margin: "0 auto", display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
            <div style={{ flex: "999 1 600px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Pick a fund</h2>
              <section aria-label="Funds" style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 12 }}>
                {FUNDS.map((x) => (
                  <button key={x.k} onClick={() => setFund(x.k)} aria-pressed={fund === x.k}
                          style={{ ...card, borderColor: fund === x.k ? "#D4CF5A" : "#1F2733", padding: 18, textAlign: "left", cursor: "pointer", color: "#F1F5F9",
                                   display: "flex", flexDirection: "column", gap: 6, fontFamily: "inherit" }}>
                    <span style={{ fontSize: 18, fontWeight: 700 }}>{x.name}</span>
                    <span style={{ fontSize: 14, lineHeight: 1.5, color: muted }}>{x.line}</span>
                  </button>
                ))}
              </section>

              <h2 style={{ margin: "8px 0 0", fontSize: 20, fontWeight: 700 }}>Set your risk</h2>
              <section style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                {RISKS.map(([k, l]) => <button key={k} onClick={() => setRisk(k)} style={chip(risk === k)}>{l}</button>)}
                <span style={{ fontSize: 14, color: muted, marginLeft: 8 }}>{cap < 1 ? `At most ${cap * 100}% in one union.` : "One union may take it all."}</span>
              </section>

              <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <h2 style={{ margin: "8px 0 0", fontSize: 20, fontWeight: 700 }}>The unions in {f.name}</h2>
                <style>{HOVER}</style>
                {UNIONS.map((u, j) => <UnionCard key={u.id} u={u} share={shares[j]} mobile={mobile} />)}
              </section>
            </div>

            <aside style={{ ...card, flex: "1 1 320px", minWidth: 0, position: mobile ? "static" : "sticky", top: 24, padding: 24, display: "flex", flexDirection: "column", gap: 16,
                            boxShadow: "0 12px 10px 0 rgba(0,0,0,0.15), 0 5px 12px 2px rgba(0,0,0,0.06)" }}>
              <span style={label}>Your mix</span>
              <span style={{ fontSize: 24, fontWeight: 700 }}>{f.name} · {RISKS.find((r) => r[0] === risk)[1]}</span>
              <div style={{ height: 12, borderRadius: 9999, overflow: "hidden", display: "flex", background: "#1F2733" }}>
                {shares.map((s, j) => <span key={j} style={{ width: `${s * 100}%`, background: colors[j] }} />)}
              </div>
              {UNIONS.map((u, j) => (
                <div key={u.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 9999, background: colors[j] }} />{u.name}</span>
                  <b>{Math.round(shares[j] * 100)}%</b>
                </div>
              ))}
              <div style={{ height: 1, background: "#1F2733" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span style={{ color: muted }}>Target a year</span><b>3–5%</b></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span style={{ color: muted }}>Out</span><b>14 days’ notice</b></div>
              <a href={`${homeHref("/invest")}${homeHref("/invest").includes("?") ? "&" : "?"}mix=${mixParam}`} style={{ height: 48, borderRadius: 16, background: "#D4CF5A", color: "#121212", fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>Invest in this mix</a>
              <span style={{ fontSize: 14, color: muted }}>Your mix steers where the guarantee goes. Every share earns and loses alike. Targets, not guaranteed.</span>
            </aside>
          </div>
        </main>
        <Footer />
        <ComingSoonChip on={soon} />
      </div>
    </W1Ctx.Provider>
  );
}
