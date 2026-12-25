
"use client";

import styles from "./page.module.css";
import recycleStyles from "@/app/recycle/recycle.module.css";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import {
    ArrowRight,
    Leaf,
    MapPin,
    MessageCircle,
    Search,
    Share2,
    ShieldCheck
} from "lucide-react";

import { useMarket } from "@/lib/store";
import { money } from "@/lib/data";
import { Avatar } from "@/components/ui/Avatar";
import { Empty } from "@/components/ui/Empty";
import { Favorite } from "@/components/listings/Favorite";
import { Shell } from "@/components/layout/Shell";
import { Verified } from "@/components/ui/Verified";
import {
    KlothCredit,
    KlothLinks
} from "@/components/recycling/KlothLinks";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();

    const {
        ready,
        listings,
        requests,
        profile,
        inform,
        ensureThread
    } = useMarket();

    const [selected, setSelected] = useState(0);

    const item = listings.find(listing => listing.id === id);

    if (!ready) {
        return (
            <Shell title="Item details" back="/explore">
                <p>Loading listing...</p>
            </Shell>
        );
    }

    if (!item) {
        return (
            <Shell title="Item not found" back="/explore">
                <Empty
                    icon={Search}
                    title="This item is not available"
                    subtitle="Browse other items from UM students."
                    action={
                        <Link href="/explore" className="primary-button">
                            Explore items
                        </Link>
                    }
                />
            </Shell>
        );
    }

    const photos = item.images?.length
        ? item.images
        : [
              item.image,
              item.id === "calculus"
                  ? "/images/books-detail.jpg"
                  : item.id === "lamp"
                    ? "/images/lamp-detail.jpg"
                    : item.image
          ];

    const available =
        item.status === "Available" && !item.is_paused;

    // BUG-58: Identify the listing owner.
    const isOwner = Boolean(
        item.owner ||
        (
            item.owner_email &&
            profile.email &&
            item.owner_email.toLowerCase() ===
                profile.email.toLowerCase()
        )
    );

    // BUG-04: Check whether this listing is reserved
    // for the currently logged-in requester.
    const reservedForYou =
        item.status === "Reserved" &&
        requests.some(request =>
            request.listingId === item.id &&
            request.request_status === "Accepted" &&
            (
                request.is_requester ??
                (
                    Boolean(profile.email) &&
                    request.requester_email.toLowerCase() ===
                        profile.email.toLowerCase()
                )
            )
        );

    // BUG-04: Display the correct availability status
    // for owners, accepted requesters and other students.
    const statusLabel =
        item.status === "Reserved"
            ? isOwner
                ? "Reserved"
                : reservedForYou
                  ? "Reserved for you"
                  : "Reserved for someone else"
            : item.is_paused
              ? "Paused"
              : item.status;

    // BUG-58: Owners manage their listing instead
    // of opening a request form.
    const requestHref = isOwner
        ? `/sell/edit/${id}`
        : item.type === "donate"
          ? `/request-donation/${id}`
          : `/request-item/${id}`;

    const share = async () => {
        try {
            await navigator.clipboard.writeText(
                window.location.href
            );

            inform("Item link copied.");
        } catch {
            inform("Copy the page URL to share this item.");
        }
    };

    const chat = async () => {
        if (isOwner) return;

        const threadId = await ensureThread(item.id);

        if (threadId) {
            router.push(`/chat/${threadId}`);
        }
    };

    return (
        <Shell
            title="Item details"
            current="/explore"
            className={`detail-redesign ${styles.page}`}
        >
            <div className="page-crumb">
                UMLoop / Explore
            </div>

            <div className="heading-row detail-heading">
                <div>
                    <h1>{item.title}</h1>
                    <p>
                        Explore / {item.category} / {item.title}
                    </p>
                </div>

                <div className="inline-actions">
                    <Favorite id={item.id} />

                    <button
                        type="button"
                        className="outline-action"
                        onClick={() => void share()}
                    >
                        <Share2 size={15} />
                        Share
                    </button>
                </div>
            </div>

            <div className="details-layout">
                <section className="details-gallery">
                    <div className="detail-photo">
                        <img
                            src={photos[selected]}
                            alt={item.title}
                        />

                        <span className="photo-count">
                            {selected + 1} / {photos.length}
                            {" · "}
                            Seller photos
                        </span>
                    </div>

                    <div className="thumbnail-row">
                        {photos.map((photo, index) => (
                            <button
                                key={`${photo}-${index}`}
                                type="button"
                                aria-label={`View photo ${index + 1}`}
                                className={
                                    selected === index
                                        ? "selected"
                                        : ""
                                }
                                onClick={() => setSelected(index)}
                            >
                                <img src={photo} alt="" />
                            </button>
                        ))}

                        <span>Item · Detail views</span>
                    </div>

                    <div className="white-card detail-description-card">
                        <h3>{item.tagline}</h3>

                        <p>{item.description}</p>

                        <div className="detail-specs">
                            <span>
                                <small>Category</small>
                                <b>{item.category}</b>
                            </span>

                            <span>
                                <small>Condition</small>
                                <b>{item.condition}</b>
                            </span>

                            <span>
                                <small>Availability</small>
                                <b>{statusLabel}</b>
                            </span>
                        </div>
                    </div>

                    <div className="info-strip">
                        <ShieldCheck size={17} />

                        <div>
                            <b>Request first. Meet safely.</b>

                            <p>
                                Inspect the item at a public
                                campus spot. For purchases,
                                arrange payment with the seller
                                at handover.
                            </p>
                        </div>
                    </div>
                </section>

                <aside className="detail-side">
                    <div className="white-card purchase-panel">
                        <div className="chip-row">
                            <span className="chip active">
                                {item.type === "donate"
                                    ? "Donation"
                                    : item.type === "exchange"
                                      ? "Exchange"
                                      : "Buy"}
                            </span>

                            <span className="chip">
                                {item.condition}
                            </span>

                            <span className="chip">
                                {statusLabel}
                            </span>
                        </div>

                        <h2 className="purchase-title">
                            {item.title}
                        </h2>

                        <div className="detail-price">
                            {item.type === "exchange"
                                ? "Exchange"
                                : money(item.price)}
                        </div>

                        <p className="aside-muted">
                            {item.type === "donate"
                                ? "A gift to another UM student."
                                : item.type === "exchange"
                                  ? "Available for exchange with another UM student."
                                  : "Asking price · Student to student"}
                        </p>

                        <hr />

                        <h4>Campus pickup</h4>
                        <p>{item.location}</p>

                        <p className="aside-muted">
                            Agree on a time in chat. No online
                            payment is processed by UMLoop.
                        </p>

                        {/* BUG-04 and BUG-58: Correct actions by role. */}
                        {isOwner ? (
                            <Link
                                href={`/sell/edit/${id}`}
                                className="primary-button"
                            >
                                Manage my listing
                                <ArrowRight size={16} />
                            </Link>
                        ) : reservedForYou ? (
                            <Link
                                href="/activity"
                                className="primary-button"
                            >
                                View your reservation
                                <ArrowRight size={16} />
                            </Link>
                        ) : available ? (
                            <Link
                                href={requestHref}
                                className="primary-button"
                            >
                                {item.type === "donate"
                                    ? "Request donation"
                                    : item.type === "exchange"
                                      ? "Request exchange"
                                      : `Request to buy · ${money(item.price)}`}

                                <ArrowRight size={16} />
                            </Link>
                        ) : (
                            <button
                                type="button"
                                className="primary-button"
                                disabled
                            >
                                {item.status === "Reserved"
                                    ? "Reserved for someone else"
                                    : "Item unavailable"}
                            </button>
                        )}

                        {!isOwner && (
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={() => void chat()}
                            >
                                <MessageCircle size={16} />

                                Chat with{" "}
                                {item.type === "donate"
                                    ? "donor"
                                    : "owner"}
                            </button>
                        )}

                        <small>
                            Seller acceptance is required.
                            A chat offer is not a protected payment.
                        </small>
                    </div>

                    <div className="white-card detail-seller-card">
                        <Link
                            href={`/student/${encodeURIComponent(
                                item.seller
                            )}`}
                            className="deck-owner"
                        >
                            <Avatar name={item.seller} />

                            <span>
                                <b>{item.seller}</b>
                                <Verified />
                            </span>
                        </Link>

                        <Link
                            href={`/student/${encodeURIComponent(
                                item.seller
                            )}`}
                            className="outline-action full-width"
                        >
                            View seller profile &amp; reviews
                            <ArrowRight size={15} />
                        </Link>

                        <p className="aside-muted">
                            UM email verification confirms
                            eligibility, not item quality.
                        </p>
                    </div>

                    <div className="info-strip">
                        <MapPin size={18} />

                        <div>
                            <b>Make collection easy.</b>

                            <p>
                                Choose a public place, agree on
                                the time, and keep arrangements
                                in UMLoop chat.
                            </p>
                        </div>
                    </div>

                    {item.category === "Fashion" && (
                        <section
                            className={recycleStyles.recyclingNote}
                        >
                            <Leaf size={20} />

                            <div>
                                <h3>
                                    Can’t pass it on? Recycle it.
                                </h3>

                                <p>
                                    Check what Kloth Cares accepts,
                                    then take clean and dry items
                                    to a collection bin yourself.
                                    UMLoop does not collect clothing.
                                </p>

                                <KlothLinks compact />
                                <KlothCredit />
                            </div>
                        </section>
                    )}

                    <button
                        type="button"
                        className="outline-action full-width"
                        onClick={() =>
                            inform(
                                "Use Help & community guidelines to report a concern."
                            )
                        }
                    >
                        Report this listing
                    </button>
                </aside>
            </div>
        </Shell>
    );
}
