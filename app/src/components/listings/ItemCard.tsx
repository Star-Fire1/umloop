"use client";

import styles from "./ItemCard.module.css";

import Link from "next/link";
import { type Listing } from "@/lib/data";
import { money } from "@/lib/data";
import { Favorite } from "@/components/listings/Favorite";

// Card used for browsing a listing.
export function ItemCard({ item }: { item: Listing }) {
    return <article className={`item-card ${styles.card}`}>
        <Link href={`/item/${item.id}`} className="item-image-link">
            <img src={item.image} alt={item.title} />
            <span className="image-tag">
                {item.condition}
                {item.type === "donate" ? " · Donation" : ""}
            </span>
        </Link>
        <Favorite id={item.id} />
        <Link href={`/item/${item.id}`} className="item-content">
            <strong className="item-price">
                {money(item.price)}
            </strong>
            <h3>
                {item.title}
            </h3>
            <p>{item.location} · {item.seller}</p>
        </Link>
    </article>
}
