"use client";

import Link from "next/link";
import { useState } from "react";
import {
    CalendarDays,
    Check,
    Circle,
    Clock3,
    MessageCircle,
    Pause,
    PenLine,
    Plus
} from "lucide-react";

import styles from "./page.module.css";
import { BoostControl } from "@/components/listings/BoostControl";
import { ItemRow } from "@/components/listings/ItemRow";
import { Shell } from "@/components/layout/Shell";
import { Empty } from "@/components/ui/Empty";
import { useBoostHistory } from "@/hooks/useBoostHistory";
import { money } from "@/lib/data";
import { useMarket } from "@/lib/store";

const tabs = ["Campus pickups", "Completed", "Cancelled", "My listings"] as const;
type ActivityTab = (typeof tabs)[number];

// Show pickup requests and owned listings in one place.
export default function Page() {
    const {
        listings,
        requests,
        profile,
        pauseListing,
        completeRequest,
        acceptRequest,
        rejectRequest,
        cancelRequest
    } = useMarket();

    const {
        transactions,
        loading: boostsLoading,
        error: boostsError,
        addTransaction
    } = useBoostHistory();

    const [tab, setTab] = useState<ActivityTab>("Campus pickups");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const mine = listings.filter(listing => listing.owner);

    const selectedRequests = requests.filter(request => {
        if (tab === "Completed") {
            return request.request_status === "Completed";
        }

        if (tab === "Cancelled") {
            return ["Cancelled", "Rejected"].includes(request.request_status);
        }

        return ["Pending", "Accepted"].includes(request.request_status);
    });

    const selected =
        selectedRequests.find(request => request.id === selectedId) ??
        selectedRequests[0];

    const item = listings.find(listing => listing.id === selected?.listingId);

    // Prefer the role returned by the API. Fall back to local mock data.
    const isOwner =
        selected?.is_owner ??
        Boolean(
            item?.owner ||
            (item?.owner_email &&
                profile.email &&
                item.owner_email.toLowerCase() === profile.email.toLowerCase())
        );

    const isRequester =
        selected?.is_requester ??
        Boolean(
            selected &&
            profile.email &&
            selected.requester_email.toLowerCase() === profile.email.toLowerCase()
        );

    const alreadyConfirmed = isOwner
        ? Boolean(selected?.confirmed_by_owner)
        : Boolean(selected?.confirmed_by_requester);

    const requestIsPending = selected?.request_status === "Pending";
    const requestIsAccepted = selected?.request_status === "Accepted";
    const requestIsCompleted = selected?.request_status === "Completed";
    const requestIsClosed =
        selected?.request_status === "Cancelled" ||
        selected?.request_status === "Rejected";

    const performAction = async (action: (id: string) => Promise<boolean>) => {
        if (!selected || busy) return;

        setBusy(true);
        try {
            await action(selected.id);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Shell
            title="My activity"
            current="/activity"
            className={`activity-redesign ${styles.page}`}
        >
            <div className="page-crumb">UMLoop / My activity</div>

            <div className="heading-row">
                <div>
                    <h1>Your next loop is lined up.</h1>
                    <p>Track campus pickups and manage your marketplace activity.</p>
                </div>

                <Link className="outline-action" href="/sell">
                    <Plus size={16} />
                    New listing
                </Link>
            </div>

            <div className="chip-row activity-category-row">
                {tabs.map(value => (
                    <button
                        key={value}
                        type="button"
                        className={`chip ${tab === value ? "active" : ""}`}
                        onClick={() => {
                            setTab(value);
                            setSelectedId(null);
                        }}
                    >
                        {value}
                    </button>
                ))}
            </div>

            {tab === "My listings" ? (
                <div className="seller-items">
                    {mine.map(listing => {
                        const listingTransactions = transactions.filter(
                            transaction => transaction.listingId === listing.id
                        );
                        const hasCompletedBoost = listingTransactions.some(
                            transaction => transaction.status === "Completed"
                        );
                        const hasPendingBoost = listingTransactions.some(
                            transaction => transaction.status === "Pending"
                        );

                        const boostStatus = listing.is_boosted
                            ? "Promoted"
                            : hasCompletedBoost
                              ? "Previously boosted"
                              : hasPendingBoost
                                ? "Boost review pending"
                                : "Organic listing";

                        return (
                            <article
                                className="white-card seller-listing-row"
                                key={listing.id}
                            >
                                <ItemRow item={listing} />

                                <div className="seller-status">
                                    <span className="subtle-tag">
                                        {listing.is_paused ? "Paused" : listing.status}
                                    </span>
                                    <small>
                                        {boostStatus} · {money(listing.price)}
                                    </small>
                                </div>

                                <div className="inline-actions">
                                    <Link
                                        href={`/sell/edit/${listing.id}`}
                                        className="outline-action"
                                    >
                                        <PenLine size={15} />
                                        Edit
                                    </Link>

                                    <button
                                        type="button"
                                        className="outline-action"
                                        onClick={() => void pauseListing(listing.id)}
                                    >
                                        <Pause size={15} />
                                        {listing.is_paused ? "Resume" : "Pause"}
                                    </button>

                                    <Link
                                        href={`/item/${listing.id}`}
                                        className="outline-action"
                                    >
                                        View
                                    </Link>

                                    <BoostControl
                                        listing={listing}
                                        transactions={listingTransactions}
                                        loading={boostsLoading}
                                        error={boostsError}
                                        onSubmitted={addTransaction}
                                    />
                                </div>
                            </article>
                        );
                    })}

                    {mine.length === 0 && (
                        <Empty
                            icon={Plus}
                            title="No listings yet"
                            subtitle="Post an item to start a new campus loop."
                            action={
                                <Link href="/sell" className="primary-button">
                                    Create listing
                                </Link>
                            }
                        />
                    )}
                </div>
            ) : (
                <div className="activity-workspace">
                    <aside className="activity-list">
                        {selectedRequests.map(request => {
                            const listing = listings.find(
                                value => value.id === request.listingId
                            );

                            if (!listing) return null;

                            return (
                                <button
                                    key={request.id}
                                    type="button"
                                    className={`white-card activity-preview ${
                                        selected?.id === request.id ? "selected" : ""
                                    }`}
                                    onClick={() => setSelectedId(request.id)}
                                >
                                    <div className="next-item">
                                        <img src={listing.image} alt="" />
                                        <span>
                                            <b>{listing.title}</b>
                                            <strong>{money(listing.price)}</strong>
                                            <small>
                                                {listing.condition} · {listing.seller}
                                            </small>
                                        </span>
                                    </div>

                                    <span className="subtle-tag">
                                        {request.request_status === "Accepted"
                                            ? "Accepted · Pickup arranged"
                                            : request.request_status}
                                    </span>
                                    <small>{request.date}</small>
                                </button>
                            );
                        })}

                        {selectedRequests.length === 0 && (
                            <div className="white-card empty-board">
                                No requests in this section.
                            </div>
                        )}
                    </aside>

                    <section className="white-card activity-timeline-card">
                        {selected && item ? (
                            <>
                                <div className="section-heading">
                                    <h2>
                                        {item.type === "donate" ? "Donation" : "Item"} pickup
                                    </h2>
                                    <Link
                                        href={`/request/${selected.id}`}
                                        className="outline-action"
                                    >
                                        Details
                                    </Link>
                                </div>

                                <div className="next-item">
                                    <img src={item.image} alt={item.title} />
                                    <span>
                                        <b>{item.title}</b>
                                        <strong>{money(item.price)}</strong>
                                        <small>
                                            {item.condition} · {item.seller}
                                        </small>
                                    </span>
                                </div>

                                <hr />

                                <div className="activity-step">
                                    <Check size={17} />
                                    <span>Request sent to {item.seller}</span>
                                </div>

                                <div className="activity-step">
                                    <span
                                        className={
                                            requestIsAccepted || requestIsCompleted
                                                ? "step-filled"
                                                : "step-empty"
                                        }
                                    >
                                        {requestIsAccepted || requestIsCompleted ? (
                                            <Check size={17} />
                                        ) : (
                                            <Clock3 size={17} />
                                        )}
                                    </span>
                                    <span>
                                        {requestIsPending
                                            ? "Waiting for owner to accept"
                                            : requestIsClosed
                                              ? `Request ${selected.request_status.toLowerCase()}`
                                              : "Accepted · Public pickup agreed"}
                                    </span>
                                </div>

                                <div className="activity-step">
                                    <Circle size={17} />
                                    <span>
                                        Handover · {requestIsCompleted
                                            ? "Complete"
                                            : requestIsClosed
                                              ? "Not proceeding"
                                              : "Awaiting collection"}
                                    </span>
                                </div>

                                <div className="activity-step">
                                    <Circle size={17} />
                                    <span>Complete · After both students confirm</span>
                                </div>

                                <div className="info-strip">
                                    <CalendarDays size={18} />
                                    <div>
                                        <b>{selected.date}</b>
                                        <p>
                                            {selected.location ||
                                                "Agree on a public pickup spot"}
                                        </p>
                                    </div>
                                </div>

                                <div className="inline-actions">
                                    {requestIsPending && isOwner && (
                                        <>
                                            <button
                                                type="button"
                                                className="primary-button"
                                                disabled={busy}
                                                onClick={() => void performAction(acceptRequest)}
                                            >
                                                Accept
                                            </button>

                                            <button
                                                type="button"
                                                className="outline-action"
                                                disabled={busy}
                                                onClick={() => void performAction(rejectRequest)}
                                            >
                                                Reject
                                            </button>
                                        </>
                                    )}

                                    {(requestIsPending || requestIsAccepted) &&
                                        (isOwner || isRequester) && (
                                            <button
                                                type="button"
                                                className="outline-action"
                                                disabled={busy}
                                                onClick={() => void performAction(cancelRequest)}
                                            >
                                                Cancel
                                            </button>
                                        )}

                                    {requestIsAccepted &&
                                        (isOwner || isRequester) &&
                                        !alreadyConfirmed && (
                                            <button
                                                type="button"
                                                className="primary-button"
                                                disabled={busy}
                                                onClick={() => void performAction(completeRequest)}
                                            >
                                                Confirm handover
                                            </button>
                                        )}

                                    {requestIsAccepted && alreadyConfirmed && (
                                        <span className="subtle-tag">
                                            Your handover confirmation is recorded
                                        </span>
                                    )}

                                    <Link
                                        href={`/request/${selected.id}`}
                                        className="outline-action"
                                    >
                                        <MessageCircle size={15} />
                                        Open request
                                    </Link>
                                </div>

                                <p className="aside-muted">
                                    This request is not complete until both students
                                    confirm. Pending requests do not count toward impact.
                                </p>
                            </>
                        ) : (
                            <Empty
                                icon={CalendarDays}
                                title="No pickup selected"
                                subtitle="Your campus requests will appear here."
                                action={
                                    <Link className="outline-action" href="/explore">
                                        Browse campus finds
                                    </Link>
                                }
                            />
                        )}
                    </section>

                    <aside className="activity-support">
                        <div className="white-card">
                            <h3>Help</h3>
                            <p>
                                Campus pickups should happen in public areas.
                                Confirm only after receiving the item.
                            </p>
                            <Link className="outline-action full-width" href="/help">
                                Get request help
                            </Link>
                        </div>
                    </aside>
                </div>
            )}
        </Shell>
    );
}
