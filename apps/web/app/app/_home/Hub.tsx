import Link from "next/link";
import { hubTiles } from "../../../lib/hubs";
import { getSpace, personalFeatures } from "../../../lib/space";
import { Ic } from "../../_proto/Ic";

/** A tab's hub: the grid of tiles from the design. Open features link; the rest show their plan or "Soon". */
export async function Hub({ tab }: { tab: 1 | 2 | 3 | 4 }) {
  const data = await getSpace();
  const tiles = hubTiles(tab, personalFeatures(data).flatMap((g) => g.features));
  return (
    <div className="p-h2-tiles">
      {tiles.map((t) => {
        const inner = (
          <>
            <i style={{ background: `${t.color}1F`, color: t.color }}><Ic k={t.icon} c={t.color} s={18} /></i>
            <b>{t.name}</b>
            <span>{t.desc}</span>
            {t.badge ? <em className={`p-tierb ${t.state === "soon" ? "p-soon" : t.badge.includes("Hustle") ? "p-Hustle" : "p-Premium"}`}>{t.badge}</em> : null}
          </>
        );
        return t.state === "ready" && t.href ? (
          <Link key={t.key} id={t.key} href={t.href} className="p-h2-tile">{inner}</Link>
        ) : (
          <div key={t.key} id={t.key} className="p-h2-tile p-lock" title={t.state === "upgrade" ? `Part of the ${t.badge.replace("🔒 ", "")} plan` : "Coming soon to your space"}>{inner}</div>
        );
      })}
    </div>
  );
}
