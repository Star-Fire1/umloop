
"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { useMarket } from "@/lib/store";
import { Avatar } from "@/components/ui/Avatar";
import { PageIntro } from "@/components/ui/PageIntro";
import { Shell } from "@/components/layout/Shell";

function normalizeName(value: string) {
    return value
        .normalize("NFKC")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

// Show one student's public listings.
export default function Page() {
    const { name } = useParams<{ name: string }>();
    const { listings } = useMarket();

    let student = name ?? "";

    try {
        student = decodeURIComponent(student);
    } catch {
        // Keep the original value if decoding fails.
    }

    student = student.normalize("NFKC").replace(/\s+/g, " ").trim();

    const matchingListings = listings.filter(
        listing =>
            normalizeName(listing.seller) === normalizeName(student)
    );

    const displayName = matchingListings[0]?.seller ?? student;

    const items = matchingListings.filter(
        listing =>
            listing.status === "Available" &&
            !listing.is_paused
    );

    return (
        <Shell title="Student profile" back="/explore">
            <div className="profile-card white-card">
                <div className="profile-person">
                    <Avatar name={displayName} large />

                    <span>
                        <strong>{displayName}</strong>
                        <small>Campus marketplace profile</small>
                    </span>
                </div>

                <div className="profile-location">
                    <MapPin size={18} />
                    Campus pickup · Public meetup spots
                </div>
            </div>

            <PageIntro
                title="Shared by this student"
                subtitle={`${items.length} item${items.length === 1 ? "" : "s"} available in the campus loop.`}
            />

            <div className="items-grid">
                {items.map(listing => (
                    <Link
                        key={listing.id}
                        href={`/item/${listing.id}`}
                        className="white-card student-listing"
                    >
                        <img
                            src={listing.image}
                            alt={listing.title}
                        />

                        <div>
                            <b>{listing.title}</b>

                            <strong>
                                {listing.price
                                    ? `RM ${listing.price}`
                                    : "Free"}
                            </strong>
                        </div>
                    </Link>
                ))}
            </div>
        </Shell>
    );
}
