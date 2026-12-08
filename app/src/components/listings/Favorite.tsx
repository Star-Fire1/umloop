"use client";

import { Heart } from "lucide-react";
import { useWishlist } from "@/hooks/useWishlist";

// Saving a listing should not trigger its parent link.
export function Favorite({ id, className = "" }: {
    id: string;
    className?: string
}) {
    const { saved, toggleSaved } = useWishlist();
    const active = saved.includes(id);
    return <button
        type="button"
        title={active ? "Remove from wishlist" : "Save to wishlist"}
        aria-label={active ? "Remove from wishlist" : "Save to wishlist"}
        aria-pressed={active}
        className={`favorite ${className} ${active ? "is-saved" : ""}`}
        onClick={e => {
            e.stopPropagation();
            e.preventDefault();
            toggleSaved(id)
        }}
    >
        <Heart size={21} fill={active ? "currentColor" : "none"} />
    </button>
}
