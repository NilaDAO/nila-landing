// The trust's identity check for a senior investor (executive decision 8 Dec), from nila.land/invest: SEP-10 with the
// investor's own Stellar wallet (the challenge checked first: the anchor's key, this account, the home domain), then
// the anchor's /investor with that token. The details stay with the anchor; only a hash of its record id goes on
// chain (senior.set_investor by the trust's 3-of-5).
import { StellarToml, WebAuth } from "@stellar/stellar-sdk";
import { NET, wallets } from "../senior/chain";

const HOME = "anchor.nila.land";
let info;
const anchor = async () => (info ||= await StellarToml.Resolver.resolve(HOME, { timeout: 10_000 }));

async function json(r) {
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.detail || body.error || `The anchor answered ${r.status}.`);
  return body;
}

// In `npm run dev` the anchor's API goes through vite's /anchor-api proxy (its CORS lists only the nila.land sites).
const viaDev = (u) => (import.meta.env.DEV ? u.replace(/^https:\/\/anchor-api\.nila\.land/, "/anchor-api") : u);

const key = (who) => `nila.invest.sep10.${who}`;

/** A SEP-10 token for `who`, kept in this tab until it expires; one wallet signature when there is none. */
export async function signIn(who) {
  const kept = JSON.parse(sessionStorage.getItem(key(who)) || "null");
  if (kept && kept.exp * 1000 > Date.now() + 60_000) return kept.token;
  const a = await anchor();
  const c = await json(await fetch(`${viaDev(a.WEB_AUTH_ENDPOINT)}?account=${who}&home_domain=${HOME}`));
  const { clientAccountID } = WebAuth.readChallengeTx(c.transaction, a.SIGNING_KEY, NET, HOME, new URL(a.WEB_AUTH_ENDPOINT).host);
  if (clientAccountID !== who) throw new Error("The sign-in is not for your account.");
  const { signedTxXdr } = await (await wallets()).signTransaction(c.transaction, { address: who, networkPassphrase: NET });
  const { token } = await json(await fetch(viaDev(a.WEB_AUTH_ENDPOINT), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transaction: signedTxXdr }),
  }));
  const exp = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp;
  sessionStorage.setItem(key(who), JSON.stringify({ token, exp }));
  return token;
}

const api = async () => viaDev((await anchor()).NILA_ANCHOR_SERVER);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** { status: NEEDS_INFO | PROCESSING | ACCEPTED | REJECTED, fields?, provided_fields?, message? } */
export const getInvestor = async (token) => json(await fetch(`${await api()}/investor`, { headers: auth(token) }));

export const putInvestor = async (token, fields) => json(await fetch(`${await api()}/investor`, {
  method: "POST", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(fields),
}));
