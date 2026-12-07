// Meet the unions in the W1 style (7 Dec; board "Landing: unions · invest gate", nila-design page 6). Replaces the old
// UnionsPage under the redesign. The three unions of the board; a union on Stellar shows a few numbers from the event
// indexer (unionStats.js), the others are listed only. Invest is invite only: the senior pool page checks the wallet.
// Texts from the board; the ones marked NEW wait for the executive's approval.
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
  { id: "MO", name: "Mother Theresa Union", place: "Sankuraparam", members: 900,
    stellar: "GCDSPDDG6H343Y3E24DOYJNC6CBSCC6GIPJXF6HED4DLLXKCEKKLXEXW" },
  { id: "ST", name: "St Anthony Union", place: "Viriyur" },
  { id: "KA", name: "Kamadeenu Union", place: "Kallakurichi" },
];

const inr = (v) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const muted = "#94A3B8";
const card = { borderRadius: 16, background: "#121212", border: "1px solid #1F2733", padding: 20 };

function Header({ mobile }) {
  return (
    <header style={{ padding: mobile ? "40px 16px 40px" : "72px 48px 64px" }}>
      <div style={{ maxWidth: 1152, margin: "0 auto", display: "flex", flexDirection: "column", gap: mobile ? 16 : 24 }}>
        <span style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", height: 24, padding: "0 8px", borderRadius: 9999, background: "#1F2733",
                       fontSize: 12, fontWeight: 700, color: "#F1F5F9", whiteSpace: "nowrap" }}>
          <span style={{ width: 7, height: 7, borderRadius: 9999, background: "#D4CF5A", marginRight: 6, display: "inline-block", animation: "nlLive 1.8s ease-out infinite" }} />
          Meet the unions
        </span>
        <h1 style={{ margin: 0, fontSize: mobile ? 40 : 64, fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.02em" }}>Three unions, about 2,000 members</h1>
        <p style={{ margin: 0, maxWidth: 680, fontSize: mobile ? 16 : 20, lineHeight: 1.5, color: muted }}>
          Women-led unions in Tamil Nadu. Each plans its members’ year with Nila.
        </p>
      </div>
    </header>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 22, fontWeight: 700 }}>{value}</span>
      <span style={{ fontSize: 12, color: muted }}>{label}{sub ? ` · ${sub}` : ""}</span>
    </div>
  );
}

function UnionCard({ u, mobile }) {
  const { data, error } = useUnionStats(u.stellar);
  return (
    <section style={{ ...card, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ width: 44, height: 44, borderRadius: 12, background: "#1F2733", display: "flex", alignItems: "center", justifyContent: "center",
                       fontSize: 14, fontWeight: 700, color: "#D4CF5A", flexShrink: 0 }}>{u.id}</span>
        <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{u.name}</span>
          <span style={{ fontSize: 13, color: muted }}>{u.place}{u.members ? ` · ${u.members} members` : ""}</span>
        </span>
      </div>
      {u.stellar ? (
        error ? <span style={{ fontSize: 13, color: muted }}>{/* NEW */}The numbers did not load. Try again later.</span>
          : !data ? <span style={{ fontSize: 13, color: muted }}>Loading…</span>
            : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 16 }}>
                  {/* NEW: the four labels */}
                  <Stat label="Land titles" value={data.titles} />
                  <Stat label="Crop agreements" value={data.agreements} sub={inr(data.agreementsInr)} />
                  <Stat label="Cash lent" value={inr(data.cashInr)} sub={`${data.loans} loans`} />
                  <Stat label="Invested by members" value={inr(data.investedInr)} />
                </div>
                <span style={{ fontSize: 12, color: muted }}>
                  {/* NEW */}Read from Stellar mainnet through{" "}
                  <a href="https://indexer.nila.land" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>indexer.nila.land</a>, since 6 Nov 2026.
                </span>
              </>
            )
      ) : <span style={{ fontSize: 13, color: muted }}>{/* NEW */}Joining Nila.</span>}
    </section>
  );
}

function InviteOnly() {
  return (
    <section style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: muted }}>Invest: invite only</span>
      <span style={{ fontSize: 18, fontWeight: 700 }}>Wallet allowlist</span>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: muted }}>
        Investing in a union pool, and nUSD when it launches, is open to allowlisted wallets only. Connect your wallet to check.
      </p>
      <a href={homeHref("/senior")} style={{ alignSelf: "flex-start", padding: "12px 18px", borderRadius: 9999, background: "#D4CF5A", color: "#0A0A0A", fontSize: 14, fontWeight: 700 }}>
        Connect wallet
      </a>
      <p style={{ margin: 0, fontSize: 13, color: muted }}>Not on the list? Write to <a href="mailto:info@nila.land" style={{ textDecoration: "underline" }}>info@nila.land</a>. Wallets are added after KYC.</p>
    </section>
  );
}

export default function Unions({ onBack }) {
  const mobile = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [soon, comingSoon] = useComingSoon();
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
            <Header mobile={mobile} />
          </div>
        </div>
        {mobile && menu && <MobileMenu onClose={() => setMenu(false)} />}
        <main style={{ padding: mobile ? "8px 16px 64px" : "16px 48px 96px" }}>
          <div style={{ maxWidth: 1152, margin: "0 auto", display: "grid", gridTemplateColumns: mobile ? "1fr" : "minmax(0, 2fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {UNIONS.map((u) => <UnionCard key={u.id} u={u} mobile={mobile} />)}
            </div>
            <InviteOnly />
          </div>
        </main>
        <Footer />
        <ComingSoonChip on={soon} />
      </div>
    </W1Ctx.Provider>
  );
}
