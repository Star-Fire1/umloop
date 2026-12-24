"use client";

import styles from "./page.module.css";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowRight, MessageCircle, ShieldCheck } from "lucide-react";
import { useMarket } from "@/lib/store";
import { Avatar } from "@/components/ui/Avatar";
import { Chip } from "@/components/ui/Chip";
import { Shell } from "@/components/layout/Shell";
import type { Category, Wanted } from "@/types/marketplace";

// Browse requests and post a new one to the campus board.
export default function Page() {
    const { wanted, profile, addWanted } = useMarket();
    const [category, setCategory] = useState("All requests");
    const [title, setTitle] = useState("");
    const [budget, setBudget] = useState(30);
    const [kind, setKind] = useState<Category>("Tech");
    const [donation, setDonation] = useState(true);
    const [description, setDescription] = useState("");
    const [pickup, setPickup] = useState("Central Library public entrance");
    const entries = wanted.filter(item => category === "All requests" || item.category === category);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!title.trim() || !description.trim()) return;
        const post: Wanted = {
            id: `wanted-${crypto.randomUUID()}`,
            title: title.trim(), category: kind,
            budget, donation, description: `${description.trim()}\nPreferred pickup: ${pickup.trim()}`,
            requester: profile.name, faculty: profile.faculty, year: profile.year,
            posted: "Just now"
        };
        if (await addWanted(post)) { setTitle(""); setDescription(""); }
    };

    return <Shell title="Wanted" current="/wanted" className={`wanted-redesign ${styles.page}`}>
        <div className="page-crumb">UMLoop / Wanted</div>
        <div className="heading-row"><div><h1>Ask the campus. Keep it in the loop.</h1><p>Wanted requests are community posts, not requests to buy an existing listing.</p></div><Link href="/activity" className="outline-action">My requests</Link></div>
        <div className="chip-row wanted-category-row">{["All requests", "Books", "Tech", "Fashion", "Dorm", "Textile"].map(value => <Chip key={value} active={category === value} onClick={() => setCategory(value)}>{value}</Chip>)}</div>
        <div className="wanted-workspace">
            <div className="wanted-list">{entries.map(item => <article className="white-card wanted-board-card" key={item.id}>
                <div className="deck-owner"><Avatar name={item.requester} /><span><b>{item.requester}</b><small>UM student · {item.posted}</small></span></div>
                <div className="chip-row"><span className="subtle-tag">{item.category}</span><span className="subtle-tag">{item.budget ? `Up to RM${item.budget}` : "Any budget"}</span>{item.donation && <span className="subtle-tag">Open to donation</span>}</div>
                <h2>{item.title}</h2><p>{item.description}</p>
                <div className="wanted-board-footer"><small>Public campus pickup · Keep contact in chat</small><Link href={`/offer/${item.id}`} className="outline-action"><MessageCircle size={15} /> Offer an item</Link></div>
            </article>)}
                {!entries.length && <div className="white-card empty-board">No requests in this category yet.</div>}
            </div>
            <form className="white-card wanted-form" onSubmit={submit}>
                <h2>Post a Wanted request</h2><p>Tell other students what you need. Offers arrive in your inbox.</p>
                <label>What are you looking for?<input required value={title} placeholder="Scientific calculator" onChange={event => setTitle(event.target.value)} /></label>
                <div className="two-fields"><label>Budget (RM)<input type="number" min="0" max="10000" value={budget} onChange={event => setBudget(Number(event.target.value))} /></label><label>Category<select value={kind} onChange={event => setKind(event.target.value as Category)}>{["Books", "Tech", "Fashion", "Dorm", "Textile"].map(value => <option key={value}>{value}</option>)}</select></label></div>
                <div className="chip-row"><button type="button" className={`chip ${!donation ? "active" : ""}`} onClick={() => setDonation(false)}>Buy</button><button type="button" className={`chip ${donation ? "active" : ""}`} onClick={() => setDonation(true)}>Open to donation</button></div>
                <label>A little detail<textarea required value={description} onChange={event => setDescription(event.target.value)} placeholder="Looking for a working calculator for classes. I can meet at the library." /></label>
                <label>Pickup preference<input value={pickup} onChange={event => setPickup(event.target.value)} /></label>
                <div className="info-strip"><ShieldCheck size={16} /><div><b>Keep contact details private.</b><p>Do not include your email, phone number, room number or home address.</p></div></div>
                <button className="primary-button" type="submit">Post request <ArrowRight size={16} /></button>
                <small>No purchase or reservation happens when you post. Agree details and pickup in chat.</small>
            </form>
        </div>
    </Shell>;
}
