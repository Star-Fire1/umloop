import Link from "next/link";
import { ArrowLeft, CheckCircle2, XCircle, Recycle, PackageCheck, MapPin } from "lucide-react";
import { Shell } from "@/components/layout/Shell";
import { KlothCredit, KlothLinks } from "@/components/recycling/KlothLinks";
import styles from "../recycle.module.css";

const accepted = [
    ["Garments", "Including men’s and women’s underwear"],
    ["Clothing accessories", "Scarves, belts, socks, gloves, hats and similar accessories"],
    ["Footwear", "Heels, slippers, sneakers, boots and school shoes"],
    ["Bags", "Backpacks, school bags, purses and handbags"],
    ["Light household textiles", "Towels"],
    ["Children’s toys", "Plush and plastic toys and sports equipment"],
    ["Fabric remnants", "Pieces more than 1 metre long"],
];
const notAccepted = [
    "Soiled and wet goods",
    "Glass, metal, paper and plastic (except toys)",
    "Furniture, racks, pillows and mattresses",
    "Electrical appliances",
    "Fabric remnants under 1 metre and shredded clothing",
    "Rubbish",
];

// Use Kloth's published list, not a separate UMLoop acceptance policy.
export default function Page() {
    return <Shell title="Recycling guide" back="/recycle" current="/recycle" className={styles.page}>
        <div className="page-crumb">UMLoop / Recyclable / Accepted items</div>
        <div className={styles.heading}><div><span className={styles.eyebrow}><Recycle size={15} /> KLOTH CARES GUIDE</span><h1>What goes in the bin?</h1><p>Check the accepted items before you leave home. Kloth Cares manages the collection bins.</p></div><Link href="/recycle" className="outline-action"><ArrowLeft size={16} /> Back to recycle</Link></div>
        <div className={styles.guideLayout}>
            <section className={styles.panel}><h2><CheckCircle2 size={20} /> Accepted items</h2><div className={styles.guideRows}>{accepted.map(([title,detail]) => <div key={title} className={styles.guideRow}><CheckCircle2 size={17} /><span><b>{title}</b><small>{detail}</small></span></div>)}</div></section>
            <section className={styles.panel}><h2><XCircle size={20} /> Not accepted</h2><div className={styles.guideRows}>{notAccepted.map(item => <div className={styles.guideRow} key={item}><XCircle size={17} /><span><b>{item}</b></span></div>)}</div></section>
        </div>
        <section className={styles.guideBottom}><div><PackageCheck size={23} /><span><b>Pack items clean and dry</b><p>Put items in a bag or sack no larger than 50 × 55 cm and 7 kg.</p></span></div><div><MapPin size={23} /><span><b>Take items to a bin yourself</b><p>Use the Kloth Cares bin map to find a suitable location. UMLoop does not offer collection or transport.</p></span></div></section>
        <KlothLinks /><KlothCredit />
    </Shell>;
}
