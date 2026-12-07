// The home page's metrics row (W1) from the public event indexer (indexer.nila.land), read once per page view
// (one shared fetch for every figure, no polling). Each figure falls back to the board's value while loading
// (shown quietly as "…") and whenever the indexer cannot be read, so the row never shows an error.
import { useEffect, useState } from "react";

const INDEXER = "https://indexer.nila.land";
const ONE = 1e7;   // nIN on Stellar, 7 decimals (₹1 = 1 nIN)
const QUIET = { color: "#475569" };

// Every event of one contract (optionally one name), paged like unionStats.js. `path` is /events (Stellar)
// or /polygon/events (Polygon history since Dec 2025).
async function all(path, contract, name) {
  const out = [];
  let after = "";
  for (let i = 0; i < 50; i++) {
    const q = new URLSearchParams({ contract, limit: "500", ...(name ? { name } : {}), ...(after ? { after } : {}) });
    const r = await fetch(`${INDEXER}${path}?${q}`);
    if (!r.ok) throw new Error(`indexer ${r.status}`);
    const d = await r.json();
    out.push(...d.events);
    if (!d.next || !d.events.length) break;
    after = d.next;
  }
  return out;
}

async function load() {
  const [pLoans, sDrawn, sClaimed, sSet, sBurned, pNames] = await Promise.all([
    all("/polygon/events", "fund_core"),
    all("/events", "fund_core", "loan_drawn"),
    all("/events", "machinery", "voucher_claimed"),
    all("/events", "land_title", "title_set"),
    all("/events", "land_title", "title_burned"),
    all("/polygon/events", "land_title", "TitleNameSet"),
  ]);

  // Crop plans financed: every loan on Polygon's GenericFundCore (distinct loanId over LoanAccepted, LoanClaimed
  // and LoanRepaid; the first is 8 Dec 2025) plus every crop share drawn on Stellar's fund_core (distinct token id
  // over loan_drawn; one loan per crop share). Polygon loans were not moved to Stellar, so nothing counts twice.
  const polygonLoans = new Set(pLoans.filter((e) => /^Loan(Accepted|Claimed|Repaid)$/.test(e.name || "") && e.args?.loanId)
    .map((e) => e.args.loanId));
  const stellarLoans = new Set(sDrawn.map((e) => e.topics[2]));

  // Services delivered as vouchers: the price of machine work done on members' vouchers, in rupees — every
  // machinery voucher_claimed on Stellar (owner prepay + owner postpaid part + the union's part). Polygon had no
  // vouchers. None claimed yet → null, and the board's "₹ —" stays.
  const voucherInr = sClaimed.reduce((s, e) => s + Number(e.value.prepay || 0) + Number(e.value.pending || 0)
    + Number(e.value.to_union || 0), 0) / ONE;

  // Verified digital land titles: titles held now on Stellar's land_title (a title is held while its last
  // title_set/title_burned event is a set; burned and re-made on a move), minus test titles (Polygon TitleNameSet
  // name containing "test"; Stellar title ids are the Polygon token ids). Same rule as the Whisp run: not revoked,
  // not test.
  const test = new Set(pNames.filter((e) => /test/i.test(e.args?.titleName || "")).map((e) => String(e.args.tokenId)));
  const last = new Map();
  [...sSet.map((e) => [e, true]), ...sBurned.map((e) => [e, false])]
    .sort(([a], [b]) => a.ledger - b.ledger || a.id.localeCompare(b.id))
    .forEach(([e, held]) => last.set(String(e.topics[1]), held));
  const titles = [...last].filter(([id, held]) => held && !test.has(id)).length;

  return {
    financed: polygonLoans.size + stellarLoans.size,
    voucherInr: voucherInr > 0 ? voucherInr : null,
    titles: last.size ? titles : null,
  };
}

let once = null;   // one fetch per page view, shared by the desktop and mobile rows
export function useHomeMetrics() {
  const [st, setSt] = useState({ data: null, done: false });
  useEffect(() => {
    let live = true;
    once = once || load();
    once.then((data) => live && setSt({ data, done: true })).catch(() => live && setSt({ data: null, done: true }));
    return () => { live = false; };
  }, []);
  return st;
}

// One figure: "…" while loading, the live value when there is one, else the board's fallback.
export function Metric({ k, fallback, format = String }) {
  const { data, done } = useHomeMetrics();
  if (!done) return <span style={QUIET}>…</span>;
  const v = data?.[k];
  return <>{v != null ? format(v) : fallback}</>;
}

export const inr = (n) => `₹ ${Math.round(n).toLocaleString("en-IN")}`;
