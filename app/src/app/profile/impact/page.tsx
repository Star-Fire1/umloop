"use client";

import Link from "next/link";
import { Leaf, ShieldCheck } from "lucide-react";
import { useMarket } from "@/lib/store";
import { completedReuseCounts } from "@/lib/domain/marketplace";
import { Shell } from "@/components/layout/Shell";
import { money } from "@/lib/data";

// Show recorded reuse separately from the illustrative carbon concept.
export default function Page() {
    const { listings } = useMarket();
    const counts = completedReuseCounts(listings);
    const completed = Object.values(counts).reduce((total, count) => total + count, 0);
    const records = listings.filter(item => item.status === "Completed" && !item.is_test);

    return <Shell title="My sustainability impact" current="/activity" className="impact-redesign">
        <div className="page-crumb">UMLoop / My activity</div>
        <div className="heading-row"><div><h1>A considered view of reuse.</h1><p>Your sustainability impact — not a live carbon total.</p></div><Link href="/activity" className="outline-action">Impact history</Link></div>
        <div className="impact-workspace">
            <div className="impact-main">
                <section className="impact-example"><small><Leaf size={14} /> ONE LAMP EXAMPLE · NOT CREDITED</small><h2>≈3.2 kg CO₂e potentially avoided</h2><b>Illustrative estimate · not a measured footprint</b><p>Only if the lamp replaced a new equivalent purchase. This is an authored example from the design, not a validated factor or an actual credited transaction.</p></section>
                <div className="section-heading impact-history-heading"><h2>Transaction impact history</h2><span className="subtle-tag">Verified completed handovers · {completed}</span></div>
                {records.length ? records.map(item => <div className="white-card impact-record" key={item.id}><img src={item.image} alt="" /><div><h3>{item.title}</h3><strong>{money(item.price)}</strong><p>{item.seller} · Completed reuse</p><small>Carbon estimate not available without validated factors.</small></div></div>) : <div className="white-card impact-record"><Leaf size={25} /><div><h3>No verified completed handovers yet</h3><p>Demo requests and test data are not included in this count.</p></div></div>}
                <div className="info-strip"><ShieldCheck size={18} /><div><b>Another item reused. Carbon estimate not available.</b><p>No unverified factor is used to calculate real impact.</p></div></div>
            </div>
            <aside className="impact-side"><div className="white-card deck-aside-card"><h3>Reuse is the starting point.</h3><p className="aside-muted">Completed trades alone do not establish avoided emissions. The lamp example is not a verified result.</p><hr /><h4>Pending requests excluded</h4><p className="aside-muted">The same handover must not be credited to both students.</p></div><div className="white-card deck-aside-card"><h3>How estimates work</h3><p className="aside-muted">An estimate needs a new-equivalent footprint, reuse lifespan, transport and validated category factors.</p><hr /><h4>Before launch</h4><p className="aside-muted">Validated factors, uncertainty rules and confirmed replacement behaviour are required.</p><hr /><h4>No, Not sure or Skip</h4><p className="aside-muted">Reuse can still be celebrated with no avoided-carbon claim.</p></div><Link className="outline-action full-width" href="/activity">Back to activity</Link></aside>
        </div>
    </Shell>;
}
