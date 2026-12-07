// Meet the unions (7 Dec): a union's numbers from the event indexer (indexer.nila.land), no chain reads, one fetch
// per page view. Rules as the home row (homeMetrics): crop agreements since Dec 2025 = every loan on Polygon's
// GenericFundCore (distinct loanId over LoanAccepted, LoanClaimed, LoanRepaid; before Stellar a loan was the
// agreement) plus every crop agreement attested on Stellar's fund_core. Land titles: Stellar only (the titles moved
// from Polygon on 6 Nov; counting Polygon too would count them twice).
import { useEffect, useState } from "react";

const INDEXER = "https://indexer.nila.land";
const ONE = 1e7;    // nIN on Stellar, 7 decimals (₹1 = 1 nIN)
const WEI = 1e18;   // nIN on Polygon, 18 decimals

// Crop family codes as registered on Polygon FoodToken (the code sits in the token id, bits 223–204).
const FAMILY = {
  0: "Paddy", 1: "Groundnut", 2: "Sugarcane", 3: "Banana", 5: "Ragi", 6: "Sesame", 7: "Tapioca", 8: "Maize",
  9: "Green gram", 10: "Horse gram", 11: "Black gram", 13: "Turmeric", 14: "Fodder sorghum", 15: "Hybrid napier",
  16: "Sunhemp", 17: "Dhaincha", 18: "Wild indigo",
};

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

let feed = null;   // one fetch per page view for every union card
const load = () => (feed = feed || Promise.all([
  all("/events", "land_title", "title_set"), all("/events", "land_title", "title_burned"),
  all("/events", "fund_core", "food_token_attested"), all("/events", "fund_core", "loan_drawn"),
  all("/events", "fund_core", "deposit"), all("/polygon/events", "fund_core"),
]));

export async function unionStats(union, polygonUnion) {
  const [set, burned, attested, drawn, deposits, pCore] = await load();
  const last = new Map();
  [...set.map((e) => [e, true]), ...burned.map((e) => [e, false])]
    .filter(([e]) => e.topics[2] === union)
    .sort(([a], [b]) => a.ledger - b.ledger)
    .forEach(([e, held]) => last.set(e.topics[1], held));
  const mine = (es, i) => es.filter((e) => e.topics[i] === union);
  const att = mine(attested, 1), loans = mine(drawn, 1), dep = mine(deposits, 2).filter((e) => e.value.tranche === 0);
  const sum = (es, k) => es.reduce((s, e) => s + Number(e.value[k] || 0), 0) / ONE;
  // Polygon, before Stellar: one loan per loanId; its principal is the largest amount any of its events carries.
  const pLoans = new Map();
  for (const e of pCore) {
    if (!/^Loan(Accepted|Claimed|Repaid)$/.test(e.name || "") || !e.args?.loanId) continue;
    if (polygonUnion && (e.args.unionAddr || "").toLowerCase() !== polygonUnion.toLowerCase()) continue;
    const amt = Number(e.args.amount || e.args.principalPaid || 0) / WEI;
    pLoans.set(e.args.loanId, Math.max(pLoans.get(e.args.loanId) || 0, amt));
  }
  const pRepaid = new Set(pCore.filter((e) => e.name === "LoanRepaid" && e.args?.loanId
    && (!polygonUnion || (e.args.unionAddr || "").toLowerCase() === polygonUnion.toLowerCase())).map((e) => e.args.loanId));
  // Crops of the Stellar agreements, by rupees agreed.
  const crops = {};
  for (const e of att) {
    const fam = Number((BigInt("0x" + e.topics[2]) >> 204n) & 0xfffffn) / 1000 | 0;
    const name = FAMILY[fam] || `Crop ${fam}`;
    crops[name] = (crops[name] || 0) + Number(e.value.amount) / ONE;
  }
  return {
    titles: [...last.values()].filter(Boolean).length,
    agreements: att.length + pLoans.size,
    agreementsStellar: att.length,
    agreementsInr: sum(att, "amount"),
    polygonLoans: pLoans.size,
    polygonRepaid: pRepaid.size,
    polygonInr: [...pLoans.values()].reduce((a, b) => a + b, 0),
    loans: loans.length,
    borrowers: new Set(loans.map((e) => e.value.borrower)).size,
    cashInr: sum(loans, "cash"),
    investedInr: sum(dep, "amount"),
    crops: Object.entries(crops).sort((a, b) => b[1] - a[1]),
  };
}

export function useUnionStats(union, polygonUnion) {
  const [st, setSt] = useState({ data: null, error: false });
  useEffect(() => {
    if (!union) return undefined;
    let live = true;
    unionStats(union, polygonUnion).then((data) => live && setSt({ data, error: false }))
      .catch(() => live && setSt({ data: null, error: true }));
    return () => { live = false; };
  }, [union, polygonUnion]);
  return st;
}
