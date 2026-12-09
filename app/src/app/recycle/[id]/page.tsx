"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Leaf, MapPin, Recycle, ShieldCheck } from "lucide-react";
import { Shell } from "@/components/layout/Shell";
import { KlothCredit, KlothLinks } from "@/components/recycling/KlothLinks";
import { useMarket } from "@/lib/store";
import { money } from "@/lib/data";
import styles from "../recycle.module.css";

// A second-hand listing stays separate from Kloth's recycling service.
export default function Page() {
    const { id } = useParams<{ id: string }>();
    const { listings } = useMarket();
    const item = listings.find(entry => entry.id === id && entry.reuse_category === "Recyclable");

    if (!item) return <Shell title="Recyclable listing" back="/recycle" current="/recycle"><div className={styles.empty}><h1>Listing not found</h1><Link className="outline-action" href="/recycle">Back to recycling</Link></div></Shell>;

    return <Shell title="Recyclable listing" back="/recycle" current="/recycle" className={styles.page}>
        <div className="page-crumb">UMLoop / Explore / Recyclable / {item.title}</div>
        <div className={styles.heading}><div><h1>{item.title}</h1><p>Give a good item another life before recycling it.</p></div><Link className="outline-action" href="/recycle"><ArrowLeft size={16} /> Back to recycle</Link></div>
        <div className={styles.detailLayout}>
            <div><img className={styles.detailImage} src={item.image} alt={item.title} />
                <section className={styles.panel}><h2>{item.tagline}</h2><p>{item.description}</p><div className={styles.specs}><span>Condition <b>{item.condition}</b></span><span>Category <b>{item.category}</b></span><span>Status <b>{item.status}</b></span></div></section>
            </div>
            <aside className={styles.sidebar}>
                <section className={styles.panel}>
                    <span className={styles.eyebrow}>CAMPUS LISTING</span><h2>{item.title}</h2><div className={styles.detailPrice}>{money(item.price)}</div><p>{item.seller} · {item.location}</p>
                    <p className={styles.muted}>An item listed on UMLoop is not reserved until its owner accepts a request. Any campus handover is arranged between students.</p>
                    <Link className="primary-button" href={`/item/${encodeURIComponent(item.id)}`}>View listing and request <ArrowRight size={16} /></Link>
                </section>
                <section className={styles.recyclingNote}><Leaf size={21} /><div><h3>If this piece doesn’t find a new owner</h3><p>Check Kloth Cares’ accepted items, then take clean and dry items to a collection bin yourself.</p><KlothLinks compact /></div></section>
                <Link className={styles.guideButton} href="/recycle/guide"><Recycle size={16} /> See the recycling guide <ArrowRight size={16}/></Link>
                <KlothCredit />
            </aside>
        </div>
    </Shell>;
}
