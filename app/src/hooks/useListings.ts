"use client";

import { useMemo } from "react";
import { useMarket } from "@/lib/store";

// Keep list filtering in one place.
export function useListings() {
    const { listings } = useMarket();
    const available = useMemo(() => listings.filter(item => item.status === "Available"), [listings]);
    return { listings, available };
}
