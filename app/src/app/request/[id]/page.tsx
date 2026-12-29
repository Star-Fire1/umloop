
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
    CalendarCheck,
    Check,
    Circle,
    Clock3,
    HeartHandshake,
    MessageCircle,
    MoreHorizontal
} from "lucide-react";

import { useMarket } from "@/lib/store";
import { money } from "@/lib/data";
import { CheckedBadge } from "@/components/ui/CheckedBadge";
import { Empty } from "@/components/ui/Empty";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { Shell } from "@/components/layout/Shell";
import { TimelineItem } from "@/components/requests/TimelineItem";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();

    const {
        requests,
        listings,
        threads,
        profile,
        completeRequest,
        ensureThread
    } = useMarket();

    const request = requests.find(value => value.id === id);

    if (!request) {
        return (
            <Shell title="Request details" back="/activity">
                <Empty
                    icon={CalendarCheck}
                    title="Request not found"
                    subtitle="View your requests in My activity."
                    action={
                        <Link href="/activity" className="primary-button">
                            My activity
                        </Link>
                    }
                />
            </Shell>
        );
    }

    const item = listings.find(
        listing => listing.id === request.listingId
    );

    if (!item) {
        return (
            <Shell title="Request details" back="/activity">
                <p>Listing not found.</p>
            </Shell>
        );
    }

    // Determine whether this student owns the listing.
    const isOwner = request.is_owner ?? Boolean(
        item.owner ||
        (
            item.owner_email &&
            profile.email &&
            item.owner_email.toLowerCase() ===
                profile.email.toLowerCase()
        )
    );

    const isRequester = request.is_requester ?? Boolean(
        profile.email &&
        request.requester_email.toLowerCase() ===
            profile.email.toLowerCase()
    );

    // BUG-80: Display the requester, not the seller.
    const name = request.person?.trim();

    const requesterName =
        name &&
        name.toLowerCase() !== item.seller.trim().toLowerCase()
            ? name
            : "Student requester";

    const chatName = isOwner ? requesterName : item.seller;

    const active = request.request_status === "Accepted";
    const done = request.request_status === "Completed";

    const closed =
        request.request_status === "Cancelled" ||
        request.request_status === "Rejected";

    const ownerConfirmed = Boolean(request.confirmed_by_owner);
    const requesterConfirmed = Boolean(
        request.confirmed_by_requester
    );

    const alreadyConfirmed = isOwner
        ? ownerConfirmed
        : requesterConfirmed;

    const otherConfirmed = isOwner
        ? requesterConfirmed
        : ownerConfirmed;

    const otherStudent = isOwner
        ? requesterName
        : item.seller;

    // Preserve BUG-72 role-specific confirmation status.
    const handoverStatus = !active
        ? ""
        : ownerConfirmed && requesterConfirmed
          ? "Both confirmed · Completing handover"
          : alreadyConfirmed
            ? `You confirmed · Waiting for ${otherStudent}`
            : otherConfirmed
              ? `${otherStudent} confirmed · Your turn`
              : "Accepted · Pickup arranged";

    // Avoid opening the owner's own conversation.
    const chat = threads.find(thread =>
        thread.listingId === item.id &&
        (
            !isOwner ||
            thread.person.trim().toLowerCase() ===
                requesterName.toLowerCase()
        )
    );

    const openChat = async () => {
        if (isOwner) {
            router.push(
                chat?.id ? `/chat/${chat.id}` : "/inbox"
            );

            return;
        }

        const threadId =
            chat?.id || await ensureThread(item.id);

        router.push(
            threadId ? `/chat/${threadId}` : "/inbox"
        );
    };

    const mainAction = async () => {
        if (done || closed) {
            router.push("/activity");
        } else if (
            active &&
            !alreadyConfirmed &&
            (isOwner || isRequester)
        ) {
            await completeRequest(request.id);
        } else if (isOwner) {
            router.push("/activity");
        } else if (!active) {
            await openChat();
        }
    };

    const mainLabel = done || closed
        ? "Back to my activity"
        : active
          ? alreadyConfirmed
              ? "Confirmation recorded"
              : "Confirm handover"
          : isOwner
            ? "Manage request"
            : "Open chat";

    return (
        <Shell
            title="Request details"
            back="/activity"
            action={
                <Link
                    href="/help"
                    className="header-round"
                    aria-label="Request help"
                >
                    <MoreHorizontal size={20} />
                </Link>
            }
            fixedAction={
                <PrimaryButton
                    onClick={() => void mainAction()}
                    disabled={
                        active &&
                        (
                            alreadyConfirmed ||
                            (!isOwner && !isRequester)
                        )
                    }
                >
                    {mainLabel}
                    <HeartHandshake size={19} />
                </PrimaryButton>
            }
        >
            <div className="request-tracking">
                <CheckedBadge>
                    {done
                        ? "Handover completed"
                        : active
                          ? handoverStatus
                          : closed
                            ? request.request_status
                            : isOwner
                              ? `Request from ${requesterName}`
                              : "Request sent"}
                </CheckedBadge>

                <h1>
                    {done
                        ? "Handover complete."
                        : active
                          ? alreadyConfirmed
                              ? "You confirmed the handover."
                              : otherConfirmed
                                ? "It's your turn to confirm the handover."
                                : isOwner
                                  ? "Pickup arranged for your listing."
                                  : "Your pickup is arranged."
                          : closed
                            ? `Request ${request.request_status.toLowerCase()}.`
                            : isOwner
                              ? `${requesterName} sent a request.`
                              : "Request sent. Fingers crossed!"}
                </h1>

                <p>
                    {done
                        ? "Both students confirmed the handover."
                        : active
                          ? alreadyConfirmed || otherConfirmed
                              ? handoverStatus
                              : isOwner
                                ? `${requesterName} will collect your item. Agree on a public pickup spot.`
                                : `${item.seller} has saved the item for you. Meet at the agreed campus pickup spot.`
                          : closed
                            ? "This request is no longer active."
                            : isOwner
                              ? `${requesterName} requested your ${item.title}. Review their message and accept or reject the request in My activity.`
                              : `Your message was sent to ${item.seller}. You can chat while you wait for a reply.`}
                </p>

                <div className="white-card request-summary">
                    <img src={item.image} alt={item.title} />

                    <div>
                        <b>{item.title}</b>
                        <strong>{money(item.price)}</strong>

                        <small>
                            {isOwner
                                ? `Requested by ${requesterName}`
                                : `Seller: ${item.seller}`}
                        </small>

                        <small>{item.location}</small>
                    </div>
                </div>

                {/* BUG-80: Show who sent the request and their message. */}
                <div className="info-strip">
                    <MessageCircle size={18} />

                    <div>
                        <b>
                            {isOwner
                                ? `Message from ${requesterName}`
                                : `Your message to ${item.seller}`}
                        </b>

                        <p>
                            {request.message?.trim() ||
                                "No message provided."}
                        </p>

                        {isOwner && (
                            <small>
                                Request ID: {request.id}
                            </small>
                        )}
                    </div>
                </div>

                <div className="white-card pickup-card">
                    <div className="pickup-card-date">
                        <CalendarCheck size={23} />

                        <span>
                            <b>{request.date}</b>

                            <small>
                                {request.location ||
                                    "Agree on a campus pickup spot"}
                            </small>

                            <small>
                                Choose a safe public location.
                            </small>
                        </span>
                    </div>

                    <SecondaryButton
                        onClick={() => void openChat()}
                    >
                        Chat with {chatName}
                        <MessageCircle size={18} />
                    </SecondaryButton>
                </div>

                <h3>
                    {isOwner
                        ? "Request progress"
                        : "Your request journey"}
                </h3>

                <div className="timeline">
                    <TimelineItem
                        done
                        icon={Check}
                        title={
                            isOwner
                                ? "Request received"
                                : "Request sent"
                        }
                        detail={
                            isOwner
                                ? `From ${requesterName}`
                                : "Request submitted"
                        }
                    />

                    <TimelineItem
                        done={active || done}
                        icon={Check}
                        title={
                            isOwner
                                ? "Accept request"
                                : `Accepted by ${item.seller}`
                        }
                        detail={
                            active || done
                                ? "Pickup agreed"
                                : isOwner
                                  ? "Waiting for your decision"
                                  : "Waiting for owner approval"
                        }
                    />

                    <TimelineItem
                        done={done}
                        active={active}
                        icon={Clock3}
                        title="Pickup arranged"
                        detail={
                            `${request.date} · ${
                                request.location || "Campus pickup"
                            }`
                        }
                    />

                    <TimelineItem
                        done={done}
                        icon={Circle}
                        title={
                            done
                                ? "Handover confirmed"
                                : "Handover not yet confirmed"
                        }
                        detail={
                            done
                                ? "Both students have confirmed"
                                : active &&
                                    (alreadyConfirmed || otherConfirmed)
                                  ? handoverStatus
                                  : isOwner
                                    ? "Confirm after handing over the item."
                                    : "Confirm only after receiving the item."
                        }
                    />
                </div>
            </div>
        </Shell>
    );
}
