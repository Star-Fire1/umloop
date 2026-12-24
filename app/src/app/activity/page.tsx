"use client";

import styles from "./page.module.css";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Check, Circle, Clock3, MessageCircle, Pause, PenLine, Plus } from "lucide-react";
import { useMarket } from "@/lib/store";
import { money } from "@/lib/data";
import { Avatar } from "@/components/ui/Avatar";
import { Empty } from "@/components/ui/Empty";
import { ItemRow } from "@/components/listings/ItemRow";
import { Shell } from "@/components/layout/Shell";
import { BoostControl } from "@/components/listings/BoostControl";
import { useBoostHistory } from "@/hooks/useBoostHistory";

// Show pickup progress and keep owned listings one tab away.
export default function Page() {
    const { listings, requests, pauseListing, completeRequest } = useMarket();
    const { transactions, loading: boostsLoading, error: boostsError, addTransaction } = useBoostHistory();
    const [tab, setTab] = useState("Campus pickups");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const mine = listings.filter(item => item.owner);
    const selectedRequests = requests.filter(request => tab === "Completed" ? request.request_status === "Completed" : tab === "Cancelled" ? ["Cancelled", "Rejected"].includes(request.request_status) : ["Pending", "Accepted"].includes(request.request_status));
    const selected = selectedRequests.find(request => request.id === selectedId) || selectedRequests[0];
    const item = listings.find(listing => listing.id === selected?.listingId);

    return <Shell title="My activity" current="/activity" className={`activity-redesign ${styles.page}`}>
        <div className="page-crumb">UMLoop / My activity</div>
        <div className="heading-row"><div><h1>Your next loop is lined up.</h1><p>Track campus pickups and manage your marketplace activity.</p></div><Link className="outline-action" href="/sell"><Plus size={16} /> New listing</Link></div>
        <div className="chip-row activity-category-row">{["Campus pickups", "Completed", "Cancelled", "My listings"].map(value => <button key={value} className={`chip ${tab === value ? "active" : ""}`} onClick={() => { setTab(value); setSelectedId(null); }}>{value}</button>)}</div>
        {tab === "My listings" ? <div className="seller-items">
            {mine.map(listing => <article className="white-card seller-listing-row" key={listing.id}><ItemRow item={listing} /><div className="seller-status"><span className="subtle-tag">{listing.is_paused ? "Paused" : listing.status}</span><small>{listing.is_boosted ? "Promoted" : transactions.some(tx => tx.listingId === listing.id && tx.status === "Completed") ? "Previously boosted" : transactions.some(tx => tx.listingId === listing.id && tx.status === "Pending") ? "Boost review pending" : "Organic listing"} · {money(listing.price)}</small></div><div className="inline-actions"><Link href={`/sell/edit/${listing.id}`} className="outline-action"><PenLine size={15} /> Edit</Link><button className="outline-action" onClick={() => void pauseListing(listing.id)}><Pause size={15} /> {listing.is_paused ? "Resume" : "Pause"}</button><Link href={`/item/${listing.id}`} className="outline-action">View</Link><BoostControl listing={listing} transactions={transactions.filter(tx => tx.listingId === listing.id)} loading={boostsLoading} error={boostsError} onSubmitted={addTransaction} /></div></article>)}
            {!mine.length && <Empty icon={Plus} title="No listings yet" subtitle="Post an item to start a new campus loop." action={<Link href="/sell" className="primary-button">Create listing</Link>} />}
        </div> : <div className="activity-workspace">
            <aside className="activity-list">{selectedRequests.map(request => { const listing = listings.find(value => value.id === request.listingId); return listing && <button key={request.id} className={`white-card activity-preview ${selected?.id === request.id ? "selected" : ""}`} onClick={() => setSelectedId(request.id)}><div className="next-item"><img src={listing.image} alt="" /><span><b>{listing.title}</b><strong>{money(listing.price)}</strong><small>{listing.condition} · {listing.seller}</small></span></div><span className="subtle-tag">{request.request_status === "Accepted" ? "Accepted · Pickup arranged" : request.request_status}</span><small>{request.date}</small></button>; })}
                {!selectedRequests.length && <div className="white-card empty-board">No requests in this section.</div>}
            </aside>
            <section className="white-card activity-timeline-card">{selected && item ? <>
                <div className="section-heading"><h2>{item.type === "donate" ? "Donation" : "Item"} pickup</h2><Link href={`/request/${selected.id}`} className="outline-action">Details</Link></div>
                <div className="next-item"><img src={item.image} alt={item.title} /><span><b>{item.title}</b><strong>{money(item.price)}</strong><small>{item.condition} · {item.seller}</small></span></div>
                <hr />
                <div className="activity-step"><Check size={17} /><span>Request sent to {item.seller}</span></div>
                <div className="activity-step"><span className={selected.request_status !== "Pending" ? "step-filled" : "step-empty"}>{selected.request_status === "Pending" ? <Clock3 size={17} /> : <Check size={17} />}</span><span>Accepted · Public pickup agreed</span></div>
                <div className="activity-step"><Circle size={17} /><span>Handover · {selected.request_status === "Completed" ? "Complete" : "Awaiting collection"}</span></div>
                <div className="activity-step"><Circle size={17} /><span>Complete · After both students confirm</span></div>
                <div className="info-strip"><CalendarDays size={18} /><div><b>{selected.date}</b><p>{selected.location || "Agree on a public pickup spot"}</p></div></div>
                <div className="inline-actions"><button className="primary-button" disabled={selected.request_status !== "Accepted"} onClick={() => void completeRequest(selected.id)}>Confirm handover</button><Link href={`/request/${selected.id}`} className="outline-action"><MessageCircle size={15} /> Open request</Link></div>
                <p className="aside-muted">This request is not complete until both students confirm. Pending requests do not count toward impact.</p>
            </> : <Empty icon={CalendarDays} title="No pickup selected" subtitle="Your campus requests will appear here." action={<Link className="outline-action" href="/explore">Browse campus finds</Link>} />}</section>
            <aside className="activity-support"><div className="white-card"><h3>Help</h3><p>Campus pickups should happen in public areas. Confirm only after receiving the item.</p><Link className="outline-action full-width" href="/help">Get request help</Link></div></aside>
        </div>}
    </Shell>;
}
