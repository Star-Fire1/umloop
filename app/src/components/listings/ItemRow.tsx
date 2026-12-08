"use client";

import Link from "next/link";
import { money, type Listing } from "@/lib/data";
import { Favorite } from "@/components/listings/Favorite";

// Compact listing row for wishlists and activity.
export function ItemRow({ item, href, showRemove = false }: {
    item: Listing;
    href?: string;
    showRemove?: boolean
}) {
    return <div className="item-row">
        <Link href={href || `/item/${item.id}`} className="item-row-image">
            <img src={item.image} alt={item.title} />
        </Link>
        <Link href={href || `/item/${item.id}`} className="item-row-info">
            <strong>
                {item.title}
            </strong>
            <b>
                {money(item.price)}
            </b>
            <small>{item.seller} · {item.location}</small>
            <span className="available">{item.status}</span>
        </Link>
        {showRemove && <div className="item-row-favorite">
            <Favorite id={item.id} />
            <small>Remove</small>
        </div>}
    </div>
}
