"use client";

import styles from "./page.module.css";

import Link from "next/link";
import { Bell, ChevronRight, Heart, Layers3, Leaf, LockKeyhole, Moon, ShieldCheck, Sun, UserRound } from "lucide-react";
import { useMarket } from "@/lib/store";
import { Avatar } from "@/components/ui/Avatar";
import { Shell } from "@/components/layout/Shell";
import { Verified } from "@/components/ui/Verified";

const sidebarLinks = [
    { title: "Appearance", href: "/profile/appearance" },
    { title: "Sustainability impact", href: "/profile/impact" },
    { title: "My activity & listings", href: "/activity" },
    { title: "Wishlist", href: "/wishlist" },
    { title: "Community requests", href: "/wanted" },
    { title: "Notification preferences", href: "/profile/notifications" },
    { title: "Privacy & account", href: "/profile/privacy" },
    { title: "Safety & help", href: "/help" }
];

// Account details and appearance match the same page in the design.
export default function Page() {
    const { profile, settings, updateSettings, listings, requests, logout } = useMarket();
    const mine = listings.filter(listing => listing.owner);
    const themes = ["light", "dark", "system"] as const;

    return <Shell title="My account" current="/profile" className={`profile-redesign ${styles.page}`}>
        <div className="page-crumb">UMLoop / My account</div>
        <div className="heading-row"><div><h1>Your loop. Your look.</h1><p>Manage your campus identity and make UMLoop feel like you.</p></div><Link className="outline-action" href={`/student/${encodeURIComponent(profile.name)}`}><UserRound size={15} /> View public profile</Link></div>
        <div className="account-layout">
            <aside className="account-sidebar">
                <h4>Appearance</h4>
                {sidebarLinks.map((item, index) => <Link key={item.href} href={item.href} className="account-nav-link">{item.title}<ChevronRight size={15} /></Link>)}
                <button className="outline-action full-width" onClick={() => void logout()}>Sign out</button>
                <div className="info-strip"><Leaf size={18} /><div><b>Less clutter. More possibility.</b><p>Every good loop starts with a fellow student.</p></div></div>
            </aside>
            <div className="account-content">
                <section className="white-card account-profile-card">
                    <div className="deck-owner"><Avatar name={profile.name} large /><span><h2>{profile.name}</h2><Verified /><small>{profile.faculty} · {profile.year} · Universiti Malaya</small></span></div>
                    <Link href="/profile/edit" className="outline-action">Edit profile</Link>
                    <p>{profile.pickup} · Preferred public pickup</p>
                </section>
                <section className="white-card appearance-card">
                    <div className="section-heading"><div><h2>Appearance</h2><p>Choose how UMLoop looks on this device. Listings, messages and impact stay the same.</p></div><span className="subtle-tag">{settings.theme} selected</span></div>
                    <div className="theme-grid">{themes.map(theme => <button key={theme} className={`theme-card ${settings.theme === theme ? "selected" : ""}`} onClick={() => updateSettings({ theme })} aria-pressed={settings.theme === theme}>
                        <span className={`theme-preview theme-${theme}`}><i /><i /><i /><i /></span>
                        <span className="theme-name">{theme === "light" ? <Sun size={15} /> : theme === "dark" ? <Moon size={15} /> : <ShieldCheck size={15} />}{theme[0].toUpperCase() + theme.slice(1)}<span>{settings.theme === theme ? "●" : "○"}</span></span>
                    </button>)}</div>
                    <small>System follows this device. Light or Dark overrides it on this browser.</small>
                </section>
                <div className="account-panels">
                    <section className="white-card account-information"><h2>Privacy &amp; account</h2><p>Private account details · Not on your public profile</p><h4>Verified UM email</h4><div className="text-field-readonly">{profile.email || "No student email added"}</div><Link href="/profile/privacy">Public profile information <ChevronRight size={15} /></Link><Link href="/profile/privacy">Security &amp; sign-in <ChevronRight size={15} /></Link><Link href="/profile/privacy">Your information <ChevronRight size={15} /></Link></section>
                    <section className="white-card account-information"><h2>Your campus loop</h2><Link href="/activity">My activity &amp; listings <small>{mine.length} listings · {requests.length} requests</small><ChevronRight size={15} /></Link><Link href="/wishlist">Wishlist <small>Your saved campus finds</small><ChevronRight size={15} /></Link><Link href="/wanted">Community requests <small>Ask for something. Offer a little help.</small><ChevronRight size={15} /></Link><Link href="/profile/notifications">Notification preferences <small>Messages and pickup reminders</small><ChevronRight size={15} /></Link><Link href="/help">Safety &amp; help <ChevronRight size={15} /></Link></section>
                </div>
            </div>
        </div>
    </Shell>;
}
