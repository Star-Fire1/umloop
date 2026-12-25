"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Heart, Search, ShieldCheck } from "lucide-react";
import { useMarket } from "@/lib/store";
import { Chip } from "@/components/ui/Chip";
import { Empty } from "@/components/ui/Empty";
import { ItemCard } from "@/components/listings/ItemCard";
import { Shell } from "@/components/layout/Shell";

// A wishlist save is separate from an accepted request.
export default function Page() {
    const { listings, saved, requests, profile } = useMarket();
    const [tab, setTab] = useState("Saved items");
    const items = listings.filter(item => saved.includes(item.id));

    return <Shell title="Wishlist" current="/explore" className="wishlist-redesign">
        <div className="page-crumb">UMLoop / Explore</div>
        <div className="heading-row"><div><h1>Your maybe-next things.</h1><p>Saved for a second look. A save does not reserve an item.</p></div><Link className="outline-action" href="/explore"><ArrowLeft size={15} /> Back to Discover</Link></div>
        <div className="chip-row wishlist-filters"><Chip active={tab === "Saved items"} onClick={() => setTab("Saved items")}>Saved items · {items.length}</Chip><Chip active={tab === "Saved searches"} onClick={() => setTab("Saved searches")}>Saved searches · Demo</Chip></div>
        <div className="wishlist-workspace">
            <section>{tab === "Saved items" ? items.length ? <div className="items-grid">{items.map(item => <ItemCard key={item.id} item={item} />)}</div> : <Empty icon={Heart} title="Nothing saved yet" subtitle="Use the heart on a listing to keep it here." action={<Link href="/explore" className="primary-button">Browse Explore</Link>} /> : <div className="white-card saved-search-note"><h3>Saved-search alerts</h3><p>Search alerts are a proposed feature. No email or push alerts are sent in this demo.</p><Link href="/explore" className="outline-action"><Search size={15} /> Search campus items</Link></div>}
                <div className="info-strip wishlist-info"><Heart size={17} /><div><b>Still interested? Start a conversation.</b><p>Availability can change. Ask the seller before arranging a public campus pickup.</p></div></div>
            </section>
            <aside className="wishlist-sidebar"><div className="white-card deck-aside-card"><h3>Let good finds find you.</h3><p className="aside-muted">Saved-search alerts · Proposed UMLoop feature</p><hr /><h4>Calculus books</h4><p className="aside-muted">Books · Up to RM40 · Campus pickup</p><hr /><h4>Scientific calculator</h4><p className="aside-muted">Tech · Up to RM30 · Buy or donate</p><Link href="/profile/notifications" className="outline-action full-width">Notification preferences</Link></div><div className="safety-note"><ShieldCheck size={18} /><div><b>Your preferences, your pace.</b><p>Nothing is sent from this static saved-search concept.</p></div></div></aside>
        </div>
    </Shell>;
}
