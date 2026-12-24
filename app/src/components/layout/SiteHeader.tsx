"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bell, Heart, Plus, Search } from "lucide-react";
import { useMarket } from "@/lib/store";
import { shortName } from "@/lib/data";
import { Brand } from "@/components/ui/Brand";

// The same desktop header appears on every marketplace page.
export function SiteHeader({ current }: { current?: string }) {
    const router = useRouter();
    const { profile, threads } = useMarket();
    const [query, setQuery] = useState("");
    const searchInput = useRef<HTMLInputElement>(null);

    // Match the search shortcut shown in the header.
    useEffect(() => {
        const handleShortcut = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                searchInput.current?.focus();
            }
        };

        window.addEventListener("keydown", handleShortcut);
        return () => window.removeEventListener("keydown", handleShortcut);
    }, []);

    const unread = threads.reduce((total, thread) => total + thread.unread, 0);
    const links = [
        { href: "/home", label: "Home" },
        { href: "/explore", label: "Explore" },
        { href: "/recycle", label: "Recycle" },
        { href: "/wanted", label: "Wanted" },
        { href: "/inbox", label: `Inbox${unread ? ` ${unread}` : ""}` },
        { href: "/activity", label: "My activity" },
        { href: "/sell/success", label: "Seller centre" }
    ];

    const search = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        router.push(query.trim() ? `/explore?q=${encodeURIComponent(query.trim())}` : "/explore");
    };

    return <div className="site-header">
        <div className="site-utility">
            <span>Universiti Malaya · Student to student</span>
            <span>Safe campus meetups &nbsp; • &nbsp; <Link href="/help">Help &amp; community guidelines</Link></span>
        </div>
        <div className="site-mainbar">
            <Link href="/home" className="site-logo" aria-label="UMLoop home">
                <Brand />
                <span>Your campus.<br />Your marketplace.</span>
            </Link>
            <form className="site-search" onSubmit={search} role="search">
                <Search size={18} />
                <input
                    ref={searchInput}
                    aria-label="Search campus listings"
                    placeholder="Search books, tech, fashion, dorm & textile"
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                />
                <kbd>⌘ K</kbd>
            </form>
            <div className="site-main-actions">
                <Link href="/wishlist" aria-label="Wishlist" title="Wishlist"><Heart size={19} /></Link>
                <Link href="/notifications" aria-label="Notifications" title="Notifications"><Bell size={19} /></Link>
                <Link href="/profile" className="site-avatar" title="My account">{shortName(profile.name)}</Link>
                <Link href="/sell" className="site-sell"><Plus size={16} /> Sell or donate</Link>
            </div>
        </div>
        <nav className="site-nav" aria-label="Marketplace navigation">
            <div className="site-nav-main">
                {links.map(link => <Link
                    key={link.href}
                    href={link.href}
                    className={current === link.href || (link.href === "/sell/success" && current === "/sell") ? "selected" : ""}
                >{link.label}</Link>)}
            </div>
            <Link href="/profile" className={current === "/profile" ? "selected" : ""}>My account</Link>
        </nav>
    </div>;
}
