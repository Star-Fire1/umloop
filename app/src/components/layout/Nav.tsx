"use client";

import Link from "next/link";
import { Bell, Compass, Heart, Home, Inbox, Plus, Settings, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import { Brand } from "@/components/ui/Brand";

// The same links are used in the mobile tabs and desktop sidebar.
const nav: {
    label: string;
    href: string;
    Icon: LucideIcon
}[] = [
        { label: "Home", href: "/home", Icon: Home },
        { label: "Explore", href: "/explore", Icon: Compass },
        { label: "Sell", href: "/sell", Icon: Plus },
        { label: "Inbox", href: "/inbox", Icon: Inbox },
        { label: "Profile", href: "/profile", Icon: UserRound }
    ];
// Mobile navigation uses the active route to style the current tab.
export function BottomNav({ current }: { current: string }) {
    return <nav className="bottom-nav" aria-label="Main navigation">
        {nav.map(({ label, href, Icon }) => <Link
            className={`bottom-link ${current === href ? "selected" : ""} ${label === "Sell" ? "sell-link" : ""}`}
            href={href}
            key={href}
        >
            <span className="nav-icon">
                <Icon size={label === "Sell" ? 25 : 23} strokeWidth={label === "Sell" ? 2 : 1.9} />
            </span>
            <small>
                {label}
            </small>
        </Link>)}
    </nav>
}
// Show the same core routes in the desktop sidebar.
export function DesktopSidebar({ current }: { current: string }) {
    return <aside className="desktop-sidebar">
        <Link href="/home" className="sidebar-brand">
            <Brand />
            <span>A little good goes around.</span>
        </Link>
        <div className="sidebar-label">CAMPUS MARKETPLACE</div>
        <nav aria-label="Main navigation">
            {nav.map(({ label, href, Icon }) => <Link key={href} href={href} className={`sidebar-link ${current === href ? "selected" : ""}`}>
                <Icon size={21} />
                {label}
                {label === "Sell" && <Plus className="sidebar-plus" size={18} />}
            </Link>)}
        </nav>
        <div className="sidebar-divider" />
        <div className="sidebar-label">YOUR CAMPUS LOOP</div>
        <Link className="sidebar-link" href="/wishlist"><Heart size={20} />Wishlist</Link>
        <Link className="sidebar-link" href="/wanted"><Bell size={20} />Community requests</Link>
        <Link className="sidebar-link" href="/activity"><Settings size={20} />My activity</Link>
        {/* Keep the campus safety note at the foot of the sidebar. */}
        <div className="sidebar-bottom">
            <div className="sidebar-bottom-inner"><ShieldCheck size={21} />For the UM community<p>Find what you need. Pass on what you don’t.</p></div>
            <span>UMLoop · UM campus</span>
        </div>
    </aside>
}
