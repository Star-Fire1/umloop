"use client";

import styles from "./page.module.css";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { CalendarDays, MessageCircle, Send, ShieldCheck } from "lucide-react";
import { useMarket } from "@/lib/store";
import { money } from "@/lib/data";
import { Avatar } from "@/components/ui/Avatar";
import { Chip } from "@/components/ui/Chip";
import { Empty } from "@/components/ui/Empty";
import { Shell } from "@/components/layout/Shell";
import { Verified } from "@/components/ui/Verified";

// Keep conversations visible beside their request details.
export default function Page() {
    const { threads, listings, sendMessage, readThread } = useMarket();
    const [query, setQuery] = useState("");
    const [tab, setTab] = useState("All");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [draft, setDraft] = useState("");
    const unread = threads.reduce((total, thread) => total + thread.unread, 0);
    const shown = threads.filter(thread => {
        const item = listings.find(listing => listing.id === thread.listingId);
        return `${thread.person} ${item?.title || ""}`.toLowerCase().includes(query.toLowerCase()) && (tab === "All" || thread.unread > 0);
    });
    const selected = shown.find(thread => thread.id === selectedId) || shown[0];
    const item = listings.find(listing => listing.id === selected?.listingId);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!selected || !draft.trim()) return;
        if (await sendMessage(selected.id, draft.trim())) setDraft("");
    };

    return <Shell title="Inbox" current="/inbox" className={`inbox-redesign ${styles.page}`}>
        <div className="page-crumb">UMLoop / Inbox</div>
        <div className="heading-row"><div><h1>Good conversations. Good loops.</h1><p>Messages, offers and pickup plans — all in one place.</p></div></div>
        <label className="inbox-search-label"><input aria-label="Search conversations" placeholder="Search people or items" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <div className="chip-row inbox-filter-row"><Chip active={tab === "All"} onClick={() => setTab("All")}>All</Chip><Chip active={tab === "Unread"} onClick={() => setTab("Unread")}>Unread · {unread}</Chip></div>
        <div className="inbox-workspace">
            <aside className="conversation-list">
                {shown.map(thread => {
                    const listing = listings.find(value => value.id === thread.listingId);
                    return <button className={`conversation-preview white-card ${selected?.id === thread.id ? "selected" : ""}`} key={thread.id} onClick={() => { setSelectedId(thread.id); readThread(thread.id); }}>
                        <div className="deck-owner"><Avatar name={thread.person} /><span><b>{thread.person}</b><Verified /></span></div>
                        <strong>{listing?.title || "Campus conversation"} · {money(listing?.price || 0)}</strong>
                        <small>{thread.accepted ? "Accepted · Pickup arranged" : thread.messages.at(-1)?.text || "Start a conversation"}</small>
                        {thread.unread > 0 && <span className="unread-dot">{thread.unread}</span>}
                    </button>;
                })}
                {!shown.length && <p className="aside-muted">No conversations match your search.</p>}
            </aside>
            <section className="conversation-main white-card">
                {selected ? <>
                    <header className="conversation-header"><div className="deck-owner"><Avatar name={selected.person} /><span><b>{selected.person}</b><Verified /></span></div><Link href={`/chat/${selected.id}`} className="outline-action">Open chat</Link></header>
                    {selected.accepted && <div className="chip-row"><span className="subtle-tag">Accepted · Pickup arranged</span><span className="aside-muted">{item?.type === "donate" ? "Donation request" : "Item request"} · {money(item?.price || 0)}</span></div>}
                    <div className="chat-date">Today · Example conversation</div>
                    <div className="message-stack">{selected.messages.map(message => <div className={`bubble ${message.byMe ? "mine" : "theirs"}`} key={message.id}><p>{message.text}</p><small>{message.time}</small></div>)}</div>
                    {selected.accepted && <div className="info-strip"><CalendarDays size={18} /><div><b>Pickup agreed · Public campus place</b><p>Confirm the exact time and location with the other student.</p></div></div>}
                    <form className="conversation-compose" onSubmit={submit}><label htmlFor="message-draft">Reply to {selected.person}</label><div><input id="message-draft" value={draft} onChange={event => setDraft(event.target.value)} placeholder={`Message ${selected.person}…`} /><button type="submit" className="primary-button" disabled={!draft.trim()}><Send size={15} /> Send</button></div></form>
                </> : <Empty icon={MessageCircle} title="No conversations yet" subtitle="Start by asking about a listing." action={<Link href="/explore" className="outline-action">Explore items</Link>} />}
            </section>
            <aside className="conversation-info">
                <div className="white-card conversation-item-detail"><h3>Your {item?.type === "donate" ? "donation" : "item"} request</h3>
                    {item && <Link href={`/item/${item.id}`} className="next-item"><img src={item.image} alt="" /><span><b>{item.title}</b><strong>{money(item.price)}</strong><small>{item.condition} · {item.seller}</small></span></Link>}
                    <hr /><p className="aside-muted">Public campus pickup. Agree on a safe, shared location and time.</p>
                    <Link href="/activity" className="outline-action full-width">View request status</Link>
                </div>
                <div className="safety-note"><ShieldCheck size={18} /><div><b>Keep the plans on campus.</b><p>Never share passwords or verification codes in chat.</p></div></div>
            </aside>
        </div>
    </Shell>;
}
