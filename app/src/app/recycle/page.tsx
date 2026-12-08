"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Droplets, Gift, Leaf, MapPin, Recycle, ShieldCheck } from "lucide-react";
import { Shell } from "@/components/layout/Shell";
import { KlothCredit, KlothLinks } from "@/components/recycling/KlothLinks";
import { useMarket } from "@/lib/store";
import { money } from "@/lib/data";
import styles from "./recycle.module.css";

// Show the Figma recycling flow and live recyclable listings.
export default function Page() {
    const { listings } = useMarket();
    const items = listings.filter(item => item.reuse_category === "Recyclable" && item.status === "Available" && !item.is_paused);

    return <Shell title="Recycle" back="/explore" current="/recycle" className={styles.page}>
        <div className="page-crumb">UMLoop / Explore / Recyclable</div>
        <div className={styles.heading}>
            <div>
                <div className={styles.eyebrow}><Recycle size={14} /> TEXTILE RECYCLING</div>
                <h1>Can’t pass it on? Recycle it.</h1>
                <p>Old clothes, shoes and bags can be recycled instead of thrown away. Check what Kloth accepts, then drop it at a bin near campus.</p>
            </div>
            <Link href="/explore" className="outline-action">Back to listings</Link>
        </div>

        <div className={styles.layout}>
            <div className={styles.primary}>
                <section className={styles.introCard}>
                    <div className={styles.introIcon}><Leaf size={24} /></div>
                    <div>
                        <span className={styles.eyebrow}>IN PARTNERSHIP WITH KLOTH CARES</span>
                        <h2>Recycle with Kloth Cares</h2>
                        <p>Still wearable? List it first. If it doesn’t find a new owner, check Kloth’s accepted items and take it to a collection bin yourself.</p>
                        <KlothLinks />
                    </div>
                </section>

                <section className={styles.panel}>
                    <div className={styles.sectionHeading}><div><h2>Recyclable campus finds</h2><p>Fashion items with a second life ahead.</p></div><span className={styles.count}>{items.length} campus finds</span></div>
                    {items.length ? <div className={styles.itemGrid}>{items.map(item => <article className={styles.itemCard} key={item.id}>
                        <Link href={`/recycle/${encodeURIComponent(item.id)}`} className={styles.photo}><img src={item.image} alt={item.title} /><span>{item.condition}</span></Link>
                        <div className={styles.itemContent}><strong>{money(item.price)}</strong><h3>{item.title}</h3><p>{item.seller} · Campus pickup</p><Link href={`/recycle/${encodeURIComponent(item.id)}`} className={styles.cardLink}>View item <ArrowRight size={15} /></Link></div>
                    </article>)}</div> : <div className={styles.empty}><Recycle size={26} /><b>No recyclable listings yet</b><p>New listings marked Recyclable will appear here. You can still check the drop-off guide below.</p></div>}
                </section>
            </div>

            <aside className={styles.sidebar}>
                <section className={styles.panel}>
                    <h2>Three steps to recycle</h2>
                    <div className={styles.step}><span>1</span><div><b>Check the list</b><p>Confirm that Kloth accepts your item.</p></div></div>
                    <div className={styles.step}><span>2</span><div><b>Pack it clean &amp; dry</b><p>Use a bag or sack, up to 50 × 55 cm and 7 kg.</p></div></div>
                    <div className={styles.step}><span>3</span><div><b>Drop it at a bin</b><p>Find a Kloth Cares bin and bring the accepted items yourself.</p></div></div>
                    <Link href="/recycle/guide" className={styles.guideButton}>What goes in the bin? <ArrowRight size={16} /></Link>
                </section>
                <section className={styles.tip}><ShieldCheck size={20} /><div><b>Students handle their own drop-off.</b><p>UMLoop does not collect or transport clothing for recycling. Do not leave bags at campus pickup spots.</p></div></section>
                <KlothCredit />
            </aside>
        </div>
    </Shell>;
}
