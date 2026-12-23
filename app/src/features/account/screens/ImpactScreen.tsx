"use client";
import { Leaf } from "lucide-react";
import { useMarket } from "@/lib/store";
import { completedReuseCounts } from "@/lib/domain/marketplace";
import { PageIntro, Shell } from "@/components/ui/MarketplaceUI";

// Show the student's reuse and sharing activity.
export function ImpactScreen() {
    const { requests, listings, profile } = useMarket();
    // Test listings do not contribute to completed handovers.
    const totals = completedReuseCounts(listings);
    // D3: Recyclable is reported separately from the reuse total.
    const completed = totals.Exchange + totals.Donation + totals["Affordable Resale"];
    const recycled = totals.Recyclable;
    // D7 / Q18: Count completed non-test handovers received as well.
    const myEmail = profile.email?.trim().toLowerCase() ?? "";
    const received = requests.filter(r =>
        r.request_status === "Completed" &&
        !r.is_test &&
        (r.is_requester ?? (Boolean(myEmail) && r.requester_email?.trim().toLowerCase() === myEmail))
    ).length;
    // Count the student's donation listings separately.
    const donated = listings.filter(l => l.owner && l.type === "donate").length;
    const shared = listings.filter(l => l.owner).length;

    return <Shell title="My sustainability impact" back="/profile">
        <PageIntro title="Every little loop counts." subtitle="Keep things useful. Keep them in the community." />
        <div className="impact-hero">
            <Leaf size={32} />
            <h2>Good things go around.</h2>
            <p>Buying pre-loved and sharing items can help reduce waste on campus.</p>
        </div>
        {/* Show totals without treating test records as completed reuse or mixing in recyclables. */}
        <div className="impact-stats">
            <div className="white-card">
                <strong>{completed}</strong>
                <span>Reuse handovers completed</span>
            </div>
            <div className="white-card">
                <strong>{received}</strong>
                <span>Items received</span>
            </div>
            <div className="white-card">
                <strong>{recycled}</strong>
                <span>Recyclable handovers</span>
            </div>
            <div className="white-card">
                <strong>{donated}</strong>
                <span>Items offered for donation</span>
            </div>
            <div className="white-card">
                <strong>{shared}</strong>
                <span>Listings shared</span>
            </div>
        </div>
        <p className="helper">Completed handovers exclude test records. Recyclable items are counted separately. Waste saved is not estimated without verified data.</p>
    </Shell>;
}
