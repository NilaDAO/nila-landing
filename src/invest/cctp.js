// USDC from Polygon to the investor's own Stellar account by Circle's CCTP V2 (executive decision 7 Dec: the move
// is part of nila.land, no server). Polygon: the investor's EVM wallet approves and burns (depositForBurnWithHook to
// Stellar, domain 27). Circle attests (Iris). Stellar: the investor's Stellar wallet sends
// CctpForwarder.mint_and_forward, which mints and pays the USDC on to the account named in the hook data.
// Circle's rule (developers.circle.com/cctp/references/stellar): mintRecipient AND destinationCaller are the
// forwarder, or the USDC is stuck for good. Addresses checked on chain 7 Dec; Polygon → Stellar fee 0 (Iris fees API).
import { BrowserProvider, Contract as EvmContract, getBytes, hexlify, concat, zeroPadValue, toBeHex } from "ethers";
import { Asset, Contract, Keypair, Operation, StrKey, nativeToScVal } from "@stellar/stellar-sdk";
import { sendOp, sendOpWith } from "../senior/chain";

// The EVM chains she can send from (8 Dec): TokenMessengerV2 is the same address on each; USDC (native, Circle) and
// the CCTP domain per chain. Checked on chain 8 Dec: messenger code present, USDC symbol, Iris fee to Stellar 0 for a
// standard transfer from each.
// wait: about how many minutes Circle takes to confirm a standard transfer from that chain (8 Dec: Polygon's 1 USDC
// was burned and minted within the same minute; Ethereum and its rollups wait for Ethereum's finality, ~20 min).
export const CHAINS = {
  polygon: { name: "Polygon", id: 137, domain: 7, usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", wait: 1 },
  ethereum: { name: "Ethereum", id: 1, domain: 0, usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", wait: 20 },
  arbitrum: { name: "Arbitrum", id: 42161, domain: 3, usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", wait: 20 },
  base: { name: "Base", id: 8453, domain: 6, usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", wait: 20 },
  optimism: { name: "Optimism", id: 10, domain: 2, usdc: "0x0b2C639c533813f4Aa9D7837cAf62653d097Ff85", wait: 20 },
};
const TOKEN_MESSENGER = "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d";   // TokenMessengerV2, every chain above
const DST_DOMAIN = 27;
const STANDARD = 2000;                                                      // finality threshold: standard transfer
export const FORWARDER = "CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T";
const IRIS = "https://iris-api.circle.com/v2";
export const USDC_ASSET = new Asset("USDC", "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN");
const HORIZON = "https://horizon.stellar.org";

const ERC20 = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
];
const MESSENGER = [
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
];

export const usdc6 = (v) => (Number(v) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The forwarder's contract id as the 32 bytes CCTP addresses it by. */
const forwarder32 = () => hexlify(StrKey.decodeContract(FORWARDER));

/** Hook data for the forwarder: 24 zero bytes, version 0, then the recipient strkey's length and its UTF-8 bytes. */
export function hookFor(recipient) {
  const r = new TextEncoder().encode(recipient);
  return concat([new Uint8Array(24), zeroPadValue(toBeHex(0), 4), zeroPadValue(toBeHex(r.length), 4), r]);
}

async function evm(c) {
  if (!window.ethereum) throw new Error("No EVM wallet found in this browser.");
  const p = new BrowserProvider(window.ethereum);
  await p.send("eth_requestAccounts", []);
  if (Number((await p.getNetwork()).chainId) !== c.id) {
    await p.send("wallet_switchEthereumChain", [{ chainId: toBeHex(c.id) }]);
    return evm(c);
  }
  return p;
}

/** The EVM wallet on chain `key` (the wallet is asked to switch to it) and its USDC there. */
export async function connectEvm(key = "polygon") {
  const c = CHAINS[key];
  const p = await evm(c);
  const a = await (await p.getSigner()).getAddress();
  return { address: a, chain: key, balance: await new EvmContract(c.usdc, ERC20, p).balanceOf(a) };
}

/** Lets go of the EVM account (8 Dec), so the next connect asks which account: MetaMask revokes the page's permission;
 *  a wallet without wallet_revokePermissions simply asks again. */
export async function disconnectEvm() {
  try { await window.ethereum?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }); } catch { /* not supported */ }
}

/** Burns `units` (6 decimals) on chain `key` for `recipient` (G… or C…); resolves with the burn tx hash. */
export async function burn(units, recipient, onStep = () => {}, key = "polygon") {
  const c = CHAINS[key];
  const signer = await (await evm(c)).getSigner();
  const from = await signer.getAddress();
  const token = new EvmContract(c.usdc, ERC20, signer);
  if ((await token.allowance(from, TOKEN_MESSENGER)) < units) {
    onStep("approve");
    await (await token.approve(TOKEN_MESSENGER, units)).wait();
  }
  // Circle's minimum fee for this route, in basis points of the amount (0 on 7 Dec); maxFee must cover it.
  const fees = await fetch(`${IRIS}/burn/USDC/fees/${c.domain}/${DST_DOMAIN}`).then((r) => r.json());
  const bp = fees.find((f) => f.finalityThreshold === STANDARD)?.minimumFee ?? 0;
  const maxFee = (units * BigInt(Math.ceil(bp * 100)) + 999_999n) / 1_000_000n;
  onStep("burn");
  const fw = forwarder32();
  const tx = await new EvmContract(TOKEN_MESSENGER, MESSENGER, signer)
    .depositForBurnWithHook(units, DST_DOMAIN, fw, c.usdc, fw, maxFee, STANDARD, hookFor(recipient));
  await tx.wait();
  return tx.hash;
}

/** Circle's attestation for a burn: null until it is complete. */
export async function attestation(burnHash, key = "polygon") {
  const r = await fetch(`${IRIS}/messages/${CHAINS[key].domain}?transactionHash=${burnHash}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Circle did not answer; try again in a minute.");
  const m = (await r.json()).messages?.[0];
  if (!m || m.status !== "complete" || !m.attestation || m.attestation === "PENDING") return null;
  // Burn message V2: 148-byte header, then version (4), burn token (32), mint recipient (32), amount (32).
  const b = getBytes(m.message);
  const amount = BigInt(hexlify(b.slice(216, 248)));
  return { message: m.message, attestation: m.attestation, amount };
}

const mintOp = (att) => {
  const bytes = (h) => nativeToScVal(getBytes(h));
  return new Contract(FORWARDER).call("mint_and_forward", bytes(att.message), bytes(att.attestation));
};

/** Mints on Stellar and forwards to the recipient named at the burn; signed by `who`. */
export const receive = (who, att) => sendOp(who, mintOp(att));

/** A wallet's refusal because the call is too big for it (a Ledger: "The provided data is too large…"). */
export const tooLarge = (e) => /too large|data.*large|exceeds/i.test(String(e?.message || e || ""));

/** The receive for a Ledger (8 Dec): anyone may send mint_and_forward (the USDC goes to the account named at the burn),
 *  but its bytes are too large for a Ledger to sign. A one-time key made on this page sends it instead: her wallet
 *  opens that account with 3 XLM (a plain payment a Ledger signs), the key sends the receive, then merges its account
 *  back into hers, so the XLM less the fees returns. The key is kept on this browser until the merge, so a closed page
 *  can finish later. Nila holds nothing. */
export async function receiveRelayed(who, att, burnHash, onStep = () => {}) {
  const K = `nila.relay.${burnHash}`;
  let secret = null;
  try { secret = localStorage.getItem(K); } catch { /* this view only */ }
  const kp = secret ? Keypair.fromSecret(secret) : Keypair.random();
  try { localStorage.setItem(K, kp.secret()); } catch { /* this view only */ }
  const exists = await fetch(`${HORIZON}/accounts/${kp.publicKey()}`).then((r) => r.ok, () => false);
  if (!exists) { onStep("fund"); await sendOp(who, Operation.createAccount({ destination: kp.publicKey(), startingBalance: "3" })); }
  onStep("relay");
  try { await sendOpWith(kp, mintOp(att)); }
  catch (e) { if (!/failed/i.test(String(e?.message))) throw e; /* already received: still merge back */ }
  onStep("merge");
  await sendOpWith(kp, Operation.accountMerge({ destination: who }));
  try { localStorage.removeItem(K); } catch { /* gone with the page */ }
}

/** A classic (G…) account needs a USDC trustline before the forwarder can pay it. */
/** true, false, or "unopened" when the account is not on Stellar yet (a new MetaMask one: the trust opens it at the
 *  identity accept, 8 Dec). */
export async function hasTrustline(who) {
  if (!who.startsWith("G")) return true;
  const r = await fetch(`${HORIZON}/accounts/${who}`);
  if (r.status === 404) return "unopened";
  if (!r.ok) return false;
  const { balances } = await r.json();
  return balances.some((b) => b.asset_code === USDC_ASSET.getCode() && b.asset_issuer === USDC_ASSET.getIssuer());
}

export const addTrustline = (who) => sendOp(who, Operation.changeTrust({ asset: USDC_ASSET }));
