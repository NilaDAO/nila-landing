// USDC from Polygon to the investor's own Stellar account by Circle's CCTP V2 (executive decision 7 Dec: the move
// is part of nila.land, no server). Polygon: the investor's EVM wallet approves and burns (depositForBurnWithHook to
// Stellar, domain 27). Circle attests (Iris). Stellar: the investor's Stellar wallet sends
// CctpForwarder.mint_and_forward, which mints and pays the USDC on to the account named in the hook data.
// Circle's rule (developers.circle.com/cctp/references/stellar): mintRecipient AND destinationCaller are the
// forwarder, or the USDC is stuck for good. Addresses checked on chain 7 Dec; Polygon → Stellar fee 0 (Iris fees API).
import { BrowserProvider, Contract as EvmContract, getBytes, hexlify, concat, zeroPadValue, toBeHex } from "ethers";
import { Asset, Contract, Operation, StrKey, nativeToScVal } from "@stellar/stellar-sdk";
import { sendOp } from "../senior/chain";

const POLYGON = 137;
const POLYGON_USDC = "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359";
const TOKEN_MESSENGER = "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d";   // TokenMessengerV2, Polygon PoS
const SRC_DOMAIN = 7, DST_DOMAIN = 27;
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

async function evm() {
  if (!window.ethereum) throw new Error("No EVM wallet found in this browser.");
  const p = new BrowserProvider(window.ethereum);
  await p.send("eth_requestAccounts", []);
  if (Number((await p.getNetwork()).chainId) !== POLYGON) {
    await p.send("wallet_switchEthereumChain", [{ chainId: "0x89" }]);
    return evm();
  }
  return p;
}

export async function connectEvm() {
  const p = await evm();
  const a = await (await p.getSigner()).getAddress();
  return { address: a, balance: await new EvmContract(POLYGON_USDC, ERC20, p).balanceOf(a) };
}

/** Burns `units` (6 decimals) on Polygon for `recipient` (G… or C…); resolves with the burn tx hash. */
export async function burn(units, recipient, onStep = () => {}) {
  const signer = await (await evm()).getSigner();
  const from = await signer.getAddress();
  const token = new EvmContract(POLYGON_USDC, ERC20, signer);
  if ((await token.allowance(from, TOKEN_MESSENGER)) < units) {
    onStep("approve");
    await (await token.approve(TOKEN_MESSENGER, units)).wait();
  }
  // Circle's minimum fee for this route, in basis points of the amount (0 on 7 Dec); maxFee must cover it.
  const fees = await fetch(`${IRIS}/burn/USDC/fees/${SRC_DOMAIN}/${DST_DOMAIN}`).then((r) => r.json());
  const bp = fees.find((f) => f.finalityThreshold === STANDARD)?.minimumFee ?? 0;
  const maxFee = (units * BigInt(Math.ceil(bp * 100)) + 999_999n) / 1_000_000n;
  onStep("burn");
  const fw = forwarder32();
  const tx = await new EvmContract(TOKEN_MESSENGER, MESSENGER, signer)
    .depositForBurnWithHook(units, DST_DOMAIN, fw, POLYGON_USDC, fw, maxFee, STANDARD, hookFor(recipient));
  await tx.wait();
  return tx.hash;
}

/** Circle's attestation for a burn: null until it is complete. */
export async function attestation(burnHash) {
  const r = await fetch(`${IRIS}/messages/${SRC_DOMAIN}?transactionHash=${burnHash}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Circle did not answer; try again in a minute.");
  const m = (await r.json()).messages?.[0];
  if (!m || m.status !== "complete" || !m.attestation || m.attestation === "PENDING") return null;
  // Burn message V2: 148-byte header, then version (4), burn token (32), mint recipient (32), amount (32).
  const b = getBytes(m.message);
  const amount = BigInt(hexlify(b.slice(216, 248)));
  return { message: m.message, attestation: m.attestation, amount };
}

/** Mints on Stellar and forwards to the recipient named at the burn; signed by `who`. */
export function receive(who, att) {
  const bytes = (h) => nativeToScVal(getBytes(h));
  return sendOp(who, new Contract(FORWARDER).call("mint_and_forward", bytes(att.message), bytes(att.attestation)));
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
