// "Verified digital land titles" (Carst, 12 Nov): live titles only — minted, minus revoked and test titles.
// Live from the event indexer (homeMetrics.jsx: titles held now on Stellar's land_title, test titles left out).
// If the indexer cannot be read: the last FAO Whisp run (/audit/whisp.json, titles_live), then
// NilaLandTitle.totalSupply on Polygon, then the board's figure.
import { useEffect, useState } from "react";
import { useLandHolders } from "../hooks/useLandHolders";
import { Metric } from "./homeMetrics.jsx";

export default function LandTitles({ fallback }) {
  const { data } = useLandHolders();
  const [live, setLive] = useState(null);
  useEffect(() => {
    fetch("/audit/whisp.json").then((r) => (r.ok ? r.json() : null)).then((d) => setLive(d?.titles_live ?? null)).catch(() => {});
  }, []);
  return <Metric k="titles" fallback={live != null ? String(live) : data != null ? String(data) : fallback} />;
}
