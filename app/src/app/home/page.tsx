"use client";

import styles from "./page.module.css";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Heart, MapPin, RotateCcw, ShieldCheck } from "lucide-react";
import { useMarket } from "@/lib/store";
import { useListings } from "@/hooks/useListings";
import { money } from "@/lib/data";
import { Avatar } from "@/components/ui/Avatar";
import { Favorite } from "@/components/listings/Favorite";
import { Shell } from "@/components/layout/Shell";
import { Verified } from "@/components/ui/Verified";

// The home deck saves interests without making a reservation.
export default function Page() {
    const { profile, saved, toggleSaved } = useMarket();
    const { available } = useListings();
    const items = available.filter(item => !item.is_paused);
    const [position, setPosition] = useState(0);
    const [history, setHistory] = useState<{ index: number; action: string; title: string; added: boolean }[]>([]);
    const item = items[position % Math.max(items.length, 1)];
    const next = items[(position + 1) % Math.max(items.length, 1)];

    const decide = (action: "Saved" | "Passed") => {
        if (!item) return;
        const added = action === "Saved" && !saved.includes(item.id);
        if (added) void toggleSaved(item.id);
        setHistory(previous => [{ index: position, action, title: item.title, added }, ...previous].slice(0, 5));
        setPosition(previous => previous + 1);
    };

    const undo = () => {
        const last = history[0];
        if (!last) return;
        const prior = items[last.index % items.length];
        if (last.added && prior && saved.includes(prior.id)) void toggleSaved(prior.id);
        setPosition(last.index);
        setHistory(previous => previous.slice(1));
    };

    return <Shell title="Home" current="/home" className={`home-redesign ${styles.page}`}>
        <div className="page-crumb">UMLoop / Home</div>
        <div className="heading-row">
            <div>
                <h1>A good find is just around campus.</h1>
                <p>One item at a time. Pass it by or save it for later — the choice is yours.</p>
            </div>
            <Link href="/wishlist" className="outline-action"><Heart size={16} /> Open Wishlist</Link>
        </div>
        <div className="home-deck-layout">
            <section className="deck-main">
                <div className="deck-subnav">
                    <div className="chip-row">
                        <span className="chip active">For you</span>
                        <Link href="/explore?type=sell" className="chip">Buy</Link>
                        <Link href="/explore?type=donate" className="chip">Donate</Link>
                        <Link href="/explore?type=exchange" className="chip">Exchange</Link>
                        <Link href="/explore" className="chip">Near me</Link>
                    </div>
                    <small>{items.length ? `${position % items.length + 1}`.padStart(2, "0") : "00"} / {`${items.length}`.padStart(2, "0")} · Campus finds</small>
                </div>
                {item ? <>
                    <div className="deck-card">
                        <Link href={`/item/${item.id}`} className="deck-image">
                            <img src={item.image} alt={item.title} />
                        </Link>
                        <div className="deck-details">
                            <div className="chip-row"><span className="subtle-tag">{item.condition} · {item.category}</span></div>
                            <strong className="deck-price">{money(item.price)}</strong>
                            <h2>{item.title}</h2>
                            <p>{item.tagline}. {item.description}</p>
                            <div className="deck-owner"><Avatar name={item.seller} /><span><b>{item.seller}</b><Verified /></span></div>
                            <div className="deck-location"><MapPin size={15} />{item.location}</div>
                            <Link href={`/item/${item.id}`} className="outline-action deck-detail-link">View full details <ArrowRight size={15} /></Link>
                        </div>
                    </div>
                    <div className="deck-buttons">
                        <button onClick={() => decide("Passed")} className="secondary-button"><ArrowLeft size={17} /> Pass · ←</button>
                        <button onClick={undo} disabled={!history.length} className="yellow-button"><RotateCcw size={16} /> Undo previous decision</button>
                        <button onClick={() => decide("Saved")} className="primary-button"><Heart size={17} /> Interested · Save →</button>
                    </div>
                    <p className="deck-hint">Mouse controls always available · Arrow labels are optional keyboard hints. Undo reverses your last decision.</p>
                    <div className="info-strip"><Heart size={18} /><div><b>Interested means saved. Nothing more.</b><p>Saving never purchases, charges or reserves an item. A request still needs the seller’s acceptance.</p></div></div>
                </> : <div className="white-card empty-deck"><h3>No available listings yet</h3><Link href="/explore" className="outline-action">Browse Explore</Link></div>}
            </section>
            <aside className="deck-sidebar">
                <div className="white-card deck-aside-card">
                    <h3>Your campus loop</h3>
                    <div className="deck-owner"><Avatar name={profile.name} /><span><b>{profile.name}</b><small>{profile.faculty} · {profile.year}</small></span></div>
                    <hr />
                    <h4>Recent decisions</h4>
                    {history.length ? history.slice(0, 2).map((entry, i) => <div className="recent-decision" key={`${entry.index}-${i}`}><b>{entry.action}</b> {entry.title}</div>) : <p className="aside-muted">Save a find or pass to start your campus loop.</p>}
                    <p className="aside-muted">A save adds to Wishlist only. It does not reserve an item.</p>
                </div>
                {next && <div className="white-card deck-aside-card">
                    <h4>UP NEXT IN YOUR DECK</h4>
                    <Link className="next-item" href={`/item/${next.id}`}><img src={next.image} alt="" /><span><b>{next.title}</b><strong>{money(next.price)}</strong><small>{next.condition} · {next.seller}</small></span></Link>
                    <p className="aside-muted">A little good, passed on.</p>
                </div>}
                <div className="safety-note"><ShieldCheck size={18} /><span><b>Meet safe. Keep it on campus.</b><p>Choose a public daytime meetup and inspect the item before handover.</p></span></div>
                <Link href="/explore" className="outline-action full-width">Browse all items in Explore <ArrowRight size={15} /></Link>
            </aside>
        </div>
    </Shell>;
}
