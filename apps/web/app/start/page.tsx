import Link from "next/link";
import { AuthLayout } from "../_auth/AuthLayout";
import { Ic } from "../_proto/Ic";

const options = [
  { key: "business", title: "Velaq for Business", body: "Payroll, HR, invoices and more for your team", icon: "home", color: "#1263FC", href: null, note: "Joining your company? Use the invitation from your admin." },
  { key: "personal", title: "Velaq Personal", body: "Money, documents and work, free on your phone", icon: "people", color: "#0C7179", href: "/sign-up", note: "" },
  { key: "marketplace", title: "Velaq Marketplace", body: "List your services and find clients as a verified seller", icon: "store", color: "#B87500", href: null, note: "" },
] as const;

/** Choose a product, in the design's sign-up style. Velaq Personal is open; the others follow. */
export default async function Start({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const picked = options.find((o) => o.key === product);
  return (
    <AuthLayout scene="signup0" title="Choose your product" intro="Velaq Personal is open now. Business and the Marketplace follow."
      footer={<>Already have an account? <Link href="/sign-in" className="p-lnk">Sign in</Link></>}>
      {options.map((o) => {
        const inner = (
          <>
            <div className="p-ic" style={{ background: `${o.color}1A`, color: o.color }}><Ic k={o.icon} c={o.color} /></div>
            <div style={{ flex: 1 }}><b>{o.title} {o.href ? <span className="p-tierb p-Free">Open</span> : <span className="p-tierb p-soon">Soon</span>}</b><span>{o.body}</span></div>
          </>
        );
        return o.href ? (
          <Link key={o.key} href={o.href} className={`p-wopt${product === o.key || !product ? " p-on" : ""}`} style={{ textDecoration: "none", color: "inherit" }}>{inner}</Link>
        ) : (
          <div key={o.key} className={`p-wopt${product === o.key ? " p-on" : ""}`} aria-disabled="true">{inner}</div>
        );
      })}
      {picked && !picked.href ? <p className="form-notice" role="status">{picked.title} opens soon. {picked.note} Start with Velaq Personal today; your login will work there too.</p> : null}
      <Link href="/sign-up" className="p-wb p-p" style={{ width: "100%", marginTop: 8, textDecoration: "none" }}>Create your free account</Link>
    </AuthLayout>
  );
}
