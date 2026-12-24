"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, PenLine, Pause, Plus } from "lucide-react";
import { useMarket } from "@/lib/store";
import { money } from "@/lib/data";
import { ItemRow } from "@/components/listings/ItemRow";
import { Shell } from "@/components/layout/Shell";
import { BoostControl } from "@/components/listings/BoostControl";
import { useBoostHistory } from "@/hooks/useBoostHistory";

// Seller centre uses the last published item when one exists.
export default function Page() {
    const { listings, pauseListing } = useMarket();
    const { transactions, loading: boostsLoading, error: boostsError, addTransaction } = useBoostHistory();
    const [publishedId, setPublishedId] = useState<string | null>(null);
    useEffect(() => { setPublishedId(sessionStorage.getItem("umloop-last-listing")); }, []);
    const mine = listings.filter(item => item.owner);
    const recent = listings.find(item => item.id === publishedId);

    return <Shell title="Seller centre" current="/sell" className="seller-centre-redesign">
        <div className="page-crumb">UMLoop / Seller centre</div>
        <div className="heading-row"><div><h1>Your things, ready for their next loop.</h1><p>Manage listings, requests and pickup arrangements without the clutter.</p></div><Link href="/sell" className="site-sell"><Plus size={16} /> Create listing</Link></div>
        {recent && <div className="info-strip seller-published"><Check size={18} /><div><b>It’s in the loop! Your listing is published.</b><p>{recent.title} is now available as a free organic listing. Manage your listing below. Boosting is optional.</p></div></div>}
        <div className="seller-centre-layout">
            <aside className="white-card seller-centre-nav"><h3>Seller centre</h3><Link href="/sell/success">My listings</Link><Link href="/activity">Requests &amp; offers</Link><Link href="/activity">Pickup activity</Link><Link href="/help">Help with a listing</Link></aside>
            <div className="seller-centre-main">
                <div className="chip-row"><span className="chip active">Active · {mine.filter(item => item.status === "Available").length}</span><span className="chip">Reserved · {mine.filter(item => item.status === "Reserved").length}</span><span className="chip">Completed · {mine.filter(item => item.status === "Completed").length}</span><span className="chip">Paused · {mine.filter(item => item.is_paused).length}</span></div>
                <div className="white-card seller-centre-list"><div className="results-toolbar"><b>LISTING</b><b>STATUS / ACTIONS</b></div>
                    {mine.map(item => <div className="seller-centre-entry" key={item.id}><ItemRow item={item} /><div className="seller-centre-entry-side"><span className="subtle-tag">{item.is_paused ? "Paused" : item.status} · {item.is_boosted ? "Promoted" : transactions.some(tx => tx.listingId === item.id && tx.status === "Completed") ? "Previously boosted" : transactions.some(tx => tx.listingId === item.id && tx.status === "Pending") ? "Review pending" : "Organic listing"}</span><small>Listing price {money(item.price)} · Boost RM 5 (once per listing)</small><div className="inline-actions"><Link href={`/sell/edit/${item.id}`} className="outline-action"><PenLine size={15} /> Edit</Link><button className="outline-action" onClick={() => void pauseListing(item.id)}><Pause size={15} /> {item.is_paused ? "Resume" : "Pause"}</button><Link href={`/item/${item.id}`} className="outline-action">View listing</Link><BoostControl listing={item} transactions={transactions.filter(tx => tx.listingId === item.id)} loading={boostsLoading} error={boostsError} onSubmitted={addTransaction} /></div></div></div>)}
                    {!mine.length && <div className="empty-board">No listings posted from this account. <Link href="/sell">Create your first listing.</Link></div>}
                </div>
                <div className="account-panels"><div className="white-card seller-hint"><h3>Keep your status useful</h3><p>Reserved means a pickup is agreed. Completed means both students confirmed handover. A wishlist save does not change status.</p></div><div className="white-card seller-hint"><h3>Drafts are a safe starting point</h3><p>Prepare a clear title, photos and a public pickup location before publishing.</p><Link className="outline-action" href="/sell">Start a draft</Link></div></div>
            </div>
        </div>
    </Shell>;
}
