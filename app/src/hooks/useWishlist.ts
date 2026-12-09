"use client";

import { useMarket } from "@/lib/store";

// Share saved-item actions across cards and pages.
export function useWishlist() {
    const { saved, toggleSaved, listings } = useMarket();
    return { saved, toggleSaved, savedListings: listings.filter(item => saved.includes(item.id)) };
}
