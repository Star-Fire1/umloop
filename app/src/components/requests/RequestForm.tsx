
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Gift, MapPin, Send, ShieldCheck, X} from "lucide-react";

import { useMarket } from "@/lib/store";
import { useApi } from "@/lib/api/http";
import { money, type PickupRequest } from "@/lib/data";
import { pickupOptions } from "@/lib/format";
import { Chip } from "@/components/ui/Chip";
import { Field } from "@/components/ui/Field";
import { PageIntro } from "@/components/ui/PageIntro";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Shell } from "@/components/layout/Shell";

type RequestFormProps = {
    id: string;
    donation: boolean;
};

export function RequestForm({ id, donation }: RequestFormProps) {
    const router = useRouter();

    const {
        listings,
        profile,
        addRequest,
        ensureThread,
        inform
    } = useMarket();

    const item = listings.find(listing => listing.id === id);

    // BUG-58: Check whether this listing belongs to the current user.
    const isOwner = Boolean(
        item?.owner ||
        (
            item?.owner_email &&
            profile.email &&
            item.owner_email.toLowerCase() === profile.email.toLowerCase()
        )
    );

    const [message, setMessage] = useState(
        donation
            ? `Hi ${item?.seller || "there"}! I’m ${profile.name}, a ${profile.year} ${profile.faculty.replace("Faculty of ", "")} student. I’d love this item for my study desk. Could I collect it at the campus library tomorrow? Thank you!`
            : `Hi ${item?.seller || "there"}! I'm interested in your ${item?.title.toLowerCase() || "listing"}. Is it still available? Could we arrange a pickup at Central Library?`
    );

    const pickup = "Campus library";

    const dates = useMemo(() => pickupOptions(), []);
    const [date, setDate] = useState(dates[0].label);
    const [discuss, setDiscuss] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Update the suggested message when the listing changes.
    useEffect(() => {
        if (!item) return;

        const suggestedMessage = donation
            ? `Hi ${item.seller}! I’m ${profile.name}, a ${profile.year} ${profile.faculty.replace("Faculty of ", "")} student. I’d love this item for my study desk. Could I collect it at the campus library tomorrow? Thank you!`
            : `Hi ${item.seller}! I'm interested in your ${item.title.toLowerCase()}. Is it still available? Could we arrange a pickup at Central Library?`;

        setMessage(suggestedMessage);
    }, [item?.id]);

    if (!item) {
        return (
            <Shell title="Request item" back="/explore">
                <p>Item not found.</p>
            </Shell>
        );
    }

    // BUG-58: Block owners, even if they enter the request URL.
    if (isOwner) {
        return (
            <Shell title="Your listing" back={`/item/${id}`}>
                <div className="white-card">
                    <h2>This is your listing.</h2>

                    <p>You cannot request an item you own.</p>

                    <button
                        type="button"
                        className="primary-button"
                        onClick={() => router.push(`/sell/edit/${id}`)}
                    >
                        Manage my listing
                    </button>
                </div>
            </Shell>
        );
    }

    const send = async () => {
        if (submitting || isOwner) return;

        if (!message.trim()) {
            inform("Enter a message for the student.");
            return;
        }

        const requestId = `req-${Date.now()}`;

        const request: PickupRequest = {
            id: requestId,
            listingId: id,

            // BUG-58: Use the requester's name, not the seller's.
            person: profile.name,

            message,
            date: discuss ? "To be arranged" : date,
            pickup_at: discuss
                ? null
                : dates.find(option => option.label === date)?.at,
            location: pickup,
            request_status: "Pending",
            requester_email: profile.email,
            is_test: !useApi
        };

        setSubmitting(true);

        try {
            const created = await addRequest(request);

            if (!created) return;

            await ensureThread(id, message);

            sessionStorage.setItem(
                "umloop-last-request",
                created.id
            );

            router.push(`/request/${created.id}`);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Shell
            title={donation ? "Request donation" : "Request item"}
            back={`/item/${id}`}
            action={
                <button
                    type="button"
                    className="header-round"
                    onClick={() => router.push(`/item/${id}`)}
                    aria-label="Close"
                >
                    <X size={20} />
                </button>
            }
            fixedAction={
                <PrimaryButton
                    onClick={() => void send()}
                    disabled={submitting}
                >
                    Send request to {item.seller}
                    <Send size={19} />
                </PrimaryButton>
            }
        >
            <PageIntro
                title={
                    donation
                        ? "A good find. A friendly hello."
                        : "A good find. Your next hello."
                }
                subtitle={
                    `Let ${item.seller} know why you’d ${
                        donation
                            ? "love to give this item a new home"
                            : "like to collect this item"
                    }.`
                }
            />

            <div className="white-card request-summary">
                <img src={item.image} alt={item.title} />

                <div>
                    <b>{item.title}</b>
                    <strong>{money(item.price)}</strong>
                    <small>{item.seller} · {item.location}</small>
                </div>
            </div>

            <Field label={`Your message to ${item.seller}`}>
                <textarea
                    value={message}
                    onChange={event => setMessage(event.target.value)}
                    rows={5}
                />
            </Field>

            <h3 className="request-subheading">
                Suggest a safe pickup
            </h3>

            <div className="chip-row">
                <Chip
                    active={!discuss}
                    onClick={() => setDiscuss(false)}
                >
                    <MapPin size={15} />
                    Campus library
                </Chip>

                <Chip
                    active={discuss}
                    onClick={() => setDiscuss(true)}
                >
                    Discuss in chat
                </Chip>
            </div>

            {!discuss && (
                <Field>
                    <div className="input-icon">
                        <CalendarDays size={20} />

                        <select
                            value={date}
                            onChange={event => setDate(event.target.value)}
                        >
                            {dates.map(option => (
                                <option
                                    key={option.at}
                                    value={option.label}
                                >
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </Field>
            )}

            <small className="helper">
                Central Library public entrance. {item.seller} can
                suggest another time before accepting.
            </small>

            <div className="request-assurance">
                <Gift size={21} />

                <span>
                    <b>
                        {donation
                            ? "No payment. No obligation."
                            : `RM ${item.price} · Pay on collection.`}
                    </b>

                    <br />

                    {donation
                        ? "This is a free donation request, not a purchase."
                        : "This is only a request. No payment is taken in this frontend."}

                    {" "}Pickup is only confirmed once you both agree.
                </span>
            </div>

            <p className="verified-line">
                <ShieldCheck size={20} />
                {item.seller} sees {profile.name} · Verified UM student
            </p>
        </Shell>
    );
}
