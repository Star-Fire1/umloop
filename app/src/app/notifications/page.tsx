
"use client";

import Link from "next/link";
import { useState } from "react";
import {
    Bell,
    CalendarDays,
    Check,
    Heart,
    MessageCircle,
    ShieldCheck
} from "lucide-react";

import { useMarket } from "@/lib/store";
import { Chip } from "@/components/ui/Chip";
import { Shell } from "@/components/layout/Shell";
import type { Listing, PickupRequest } from "@/types/marketplace";

// BUG-58: Build different notifications for owners and requesters.
function requestNotification(
    request: PickupRequest,
    listing: Listing | undefined,
    email: string
) {
    const address = email.trim().toLowerCase();

    const isOwner = request.is_owner ?? Boolean(
        listing?.owner ||
        (
            address &&
            listing?.owner_email?.toLowerCase() === address
        )
    );

    const requester = request.person?.trim();

    const requesterName =
        requester &&
        requester.toLowerCase() !==
            listing?.seller.trim().toLowerCase()
            ? requester
            : "Student requester";

    const listingTitle = listing?.title || "an item";
    const status = request.request_status;

    let title: string;
    let detail: string;

    if (isOwner) {
        switch (status) {
            case "Pending":
                title = `New request from ${requesterName}`;
                detail =
                    `${requesterName} wants ${listingTitle}. ` +
                    "Review and respond in My activity.";
                break;

            case "Accepted":
                title = `Request accepted · ${requesterName}`;

                detail = request.confirmed_by_owner
                    ? `You confirmed handover. Waiting for ${requesterName}.`
                    : request.confirmed_by_requester
                      ? `${requesterName} confirmed handover. Your turn.`
                      : `Arrange pickup with ${requesterName} for ${listingTitle}.`;
                break;

            case "Rejected":
                title = `You declined ${requesterName}'s request`;
                detail = listingTitle;
                break;

            case "Cancelled":
                title = `Request cancelled · ${requesterName}`;
                detail = listingTitle;
                break;

            default:
                title = `Handover completed · ${requesterName}`;
                detail = listingTitle;
        }
    } else {
        switch (status) {
            case "Pending":
                title = "Your item request was sent";
                detail =
                    `Waiting for the owner of ${listingTitle} to respond.`;
                break;

            case "Accepted":
                title = "Your request was accepted";

                detail = request.confirmed_by_requester
                    ? "You confirmed handover. Waiting for the owner."
                    : request.confirmed_by_owner
                      ? "The owner confirmed handover. Your turn."
                      : `Arrange pickup for ${listingTitle}.`;
                break;

            case "Rejected":
                title = "Your request was declined";
                detail = listingTitle;
                break;

            case "Cancelled":
                title = "Your request was cancelled";
                detail = listingTitle;
                break;

            default:
                title = "Handover completed";
                detail = listingTitle;
        }
    }

    return {
        id: `request-${request.id}`,
        title,
        detail,
        href: `/request/${request.id}`,
        type: "Requests"
    };
}

// Show in-app notifications based on the current account's records.
export default function Page() {
    const {
        threads,
        requests,
        listings,
        profile,
        settings
    } = useMarket();

    const [tab, setTab] = useState("All");
    const [read, setRead] = useState<string[]>([]);

    const alerts = [
        ...threads
            .filter(thread => thread.unread > 0)
            .map(thread => ({
                id: `thread-${thread.id}`,
                title: `Message from ${thread.person}`,
                detail: "Open your conversation to reply.",
                href: `/chat/${thread.id}`,
                type: "Messages"
            })),

        ...requests.map(request =>
            requestNotification(
                request,
                listings.find(
                    listing => listing.id === request.listingId
                ),
                profile.email
            )
        )
    ];

    const shown = alerts.filter(alert =>
        tab === "All" ||
        (
            tab === "Unread"
                ? !read.includes(alert.id)
                : alert.type === tab
        )
    );

    return (
        <Shell
            title="Notifications"
            current="/inbox"
            className="notifications-redesign"
        >
            <div className="page-crumb">
                UMLoop / My activity
            </div>

            <div className="heading-row">
                <div>
                    <h1>Stay in the campus loop.</h1>
                    <p>
                        Request and message updates from your account.
                    </p>
                </div>

                <button
                    type="button"
                    className="outline-action"
                    onClick={() =>
                        setRead(alerts.map(alert => alert.id))
                    }
                >
                    <Check size={15} />
                    Mark all as read
                </button>
            </div>

            <div className="notifications-workspace">
                <section>
                    <div className="chip-row">
                        {[
                            "All",
                            "Unread",
                            "Messages",
                            "Requests"
                        ].map(value => (
                            <Chip
                                key={value}
                                active={tab === value}
                                onClick={() => setTab(value)}
                            >
                                {value}

                                {value === "Unread"
                                    ? ` · ${
                                        alerts.filter(
                                            alert => !read.includes(alert.id)
                                        ).length
                                    }`
                                    : ""}
                            </Chip>
                        ))}
                    </div>

                    <div className="notification-feed">
                        {shown.map(alert => (
                            <Link
                                key={alert.id}
                                href={alert.href}
                                className={`white-card notification-entry ${
                                    read.includes(alert.id)
                                        ? "read"
                                        : ""
                                }`}
                                onClick={() =>
                                    setRead(previous => [
                                        ...previous,
                                        alert.id
                                    ])
                                }
                            >
                                <span className="notification-icon">
                                    {alert.type === "Messages"
                                        ? <MessageCircle size={18} />
                                        : <CalendarDays size={18} />}
                                </span>

                                <span>
                                    <b>{alert.title}</b>
                                    <small>{alert.detail}</small>
                                </span>

                                {!read.includes(alert.id) && (
                                    <span className="notification-dot" />
                                )}
                            </Link>
                        ))}

                        {shown.length === 0 && (
                            <div className="white-card empty-board">
                                You’re all caught up.
                            </div>
                        )}
                    </div>
                </section>

                <aside className="notification-sidebar">
                    <div className="white-card deck-aside-card">
                        <h3>Your notifications</h3>

                        <p className="aside-muted">
                            Choose what stays on in your browser.
                        </p>

                        <div className="notification-setting">
                            <MessageCircle size={15} />
                            Messages &amp; offers

                            <b>
                                {settings.notifyMessages ? "On" : "Off"}
                            </b>
                        </div>

                        <div className="notification-setting">
                            <Heart size={15} />
                            Requests

                            <b>
                                {settings.notifyRequests ? "On" : "Off"}
                            </b>
                        </div>

                        <div className="notification-setting">
                            <Bell size={15} />
                            Pickup reminders

                            <b>
                                {settings.notifyPickup ? "On" : "Off"}
                            </b>
                        </div>

                        <Link
                            className="primary-button full-width"
                            href="/profile/notifications"
                        >
                            Save preferences
                        </Link>
                    </div>

                    <div className="info-strip">
                        <ShieldCheck size={17} />

                        <div>
                            <b>Verification stays private.</b>

                            <p>
                                Never share student email codes in messages.
                            </p>
                        </div>
                    </div>
                </aside>
            </div>
        </Shell>
    );
}
