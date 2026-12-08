"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, CalendarDays, Check, Heart, MessageCircle, ShieldCheck } from "lucide-react";
import { useMarket } from "@/lib/store";
import { Chip } from "@/components/ui/Chip";
import { Shell } from "@/components/layout/Shell";

// Build demo notifications from the requests and conversations on this device.
export default function Page() {
    const { threads, requests, settings } = useMarket();
    const [tab, setTab] = useState("All");
    const [read, setRead] = useState<string[]>([]);
    const alerts = [
        ...threads.filter(thread => thread.unread > 0).map(thread => ({ id: `thread-${thread.id}`, title: `Message from ${thread.person}`, detail: "Open your conversation and keep pickup plans in chat.", href: `/chat/${thread.id}`, type: "Messages" })),
        ...requests.map(request => ({ id: `request-${request.id}`, title: `Your item request is ${request.request_status.toLowerCase()}`, detail: request.date, href: `/request/${request.id}`, type: "Requests" }))
    ];
    const shown = alerts.filter(alert => tab === "All" || (tab === "Unread" ? !read.includes(alert.id) : alert.type === tab));

    return <Shell title="Notifications" current="/inbox" className="notifications-redesign">
        <div className="page-crumb">UMLoop / My activity</div>
        <div className="heading-row"><div><h1>Stay in the campus loop.</h1><p>Example activity feed · No live messages or reminders have been sent.</p></div><button className="outline-action" onClick={() => setRead(alerts.map(alert => alert.id))}><Check size={15} /> Mark all as read</button></div>
        <div className="notifications-workspace">
            <section><div className="chip-row">{["All", "Unread", "Messages", "Requests"].map(value => <Chip active={tab === value} onClick={() => setTab(value)} key={value}>{value}{value === "Unread" ? ` · ${alerts.filter(alert => !read.includes(alert.id)).length}` : ""}</Chip>)}</div>
                <div className="notification-feed">{shown.map(alert => <Link key={alert.id} href={alert.href} className={`white-card notification-entry ${read.includes(alert.id) ? "read" : ""}`} onClick={() => setRead(previous => [...previous, alert.id])}><span className="notification-icon">{alert.type === "Messages" ? <MessageCircle size={18} /> : <CalendarDays size={18} />}</span><span><b>{alert.title}</b><small>{alert.detail}</small></span>{!read.includes(alert.id) && <span className="notification-dot" />}</Link>)}{!shown.length && <div className="white-card empty-board">You’re all caught up.</div>}</div>
            </section>
            <aside className="notification-sidebar"><div className="white-card deck-aside-card"><h3>Your notifications</h3><p className="aside-muted">Choose what stays on in your browser.</p><div className="notification-setting"><MessageCircle size={15} /> Messages &amp; offers <b>{settings.notifyMessages ? "On" : "Off"}</b></div><div className="notification-setting"><Heart size={15} /> Requests <b>{settings.notifyRequests ? "On" : "Off"}</b></div><div className="notification-setting"><Bell size={15} /> Pickup reminders <b>{settings.notifyPickup ? "On" : "Off"}</b></div><Link className="primary-button full-width" href="/profile/notifications">Save preferences</Link></div><div className="info-strip"><ShieldCheck size={17} /><div><b>Verification stays private.</b><p>Never share student email codes in messages.</p></div></div></aside>
        </div>
    </Shell>;
}
