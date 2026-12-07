// Meet the unions (7 Dec): a union's numbers from the event indexer (indexer.nila.land), no chain reads.
// Every figure is a count or a sum of Stellar mainnet events since the move to Stellar (6 Nov).
import { useEffect, useState } from "react";

const INDEXER = "https://indexer.nila.land";
const ONE = 1e7;   // nIN, 7 decimals (₹1 = 1 nIN)

async function all(contract, name) {
  const out = [];
  let after = "";
  for (let i = 0; i < 50; i++) {
    const q = new URLSearchParams({ contract, name, limit: "500", ...(after ? { after } : {}) });
    const r = await fetch(`${INDEXER}/events?${q}`);
    if (!r.ok) throw new Error(`indexer ${r.status}`);
    const d = await r.json();
    out.push(...d.events);
    if (!d.next || !d.events.length) break;
    after = d.next;
  }
  return out;
}

export async function unionStats(union) {
  const [set, burned, attested, drawn, deposits] = await Promise.all([
    all("land_title", "title_set"), all("land_title", "title_burned"),
    all("fund_core", "food_token_attested"), all("fund_core", "loan_drawn"), all("fund_core", "deposit"),
  ]);
  // A title is held while its last event is a set (titles are burned and re-made on a move).
  const last = new Map();
  [...set.map((e) => [e, true]), ...burned.map((e) => [e, false])]
    .filter(([e]) => e.topics[2] === union)
    .sort(([a], [b]) => a.ledger - b.ledger)
    .forEach(([e, held]) => last.set(e.topics[1], held));
  const mine = (es, i) => es.filter((e) => e.topics[i] === union);
  const att = mine(attested, 1), loans = mine(drawn, 1), dep = mine(deposits, 2).filter((e) => e.value.tranche === 0);
  const sum = (es, k) => es.reduce((s, e) => s + Number(e.value[k] || 0), 0) / ONE;
  return {
    titles: [...last.values()].filter(Boolean).length,
    agreements: att.length,
    agreementsInr: sum(att, "amount"),
    loans: loans.length,
    borrowers: new Set(loans.map((e) => e.value.borrower)).size,
    cashInr: sum(loans, "cash"),
    investedInr: sum(dep, "amount"),
  };
}

export function useUnionStats(union) {
  const [st, setSt] = useState({ data: null, error: false });
  useEffect(() => {
    if (!union) return undefined;
    let live = true;
    unionStats(union).then((data) => live && setSt({ data, error: false })).catch(() => live && setSt({ data: null, error: true }));
    return () => { live = false; };
  }, [union]);
  return st;
}
