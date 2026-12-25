"use client";

import styles from "./page.module.css";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search, SlidersHorizontal, X } from "lucide-react";
import { useMarket } from "@/lib/store";
import { useListings } from "@/hooks/useListings";
import { Chip } from "@/components/ui/Chip";
import { Empty } from "@/components/ui/Empty";
import { ItemCard } from "@/components/listings/ItemCard";
import { Shell } from "@/components/layout/Shell";
import { CATEGORIES, defaultFilters, filterKey, loadFilters, type FilterState } from "@/lib/filters";
import { money } from "@/lib/data";
import { Field } from "@/components/ui/Field";

// Search and filter only listings that can still receive requests.
export default function Page() {
    const { paused } = useMarket();
    const { available } = useListings();
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState<string>("All");
    const [kind, setKind] = useState("All");
    const [filters, setFilters] = useState<FilterState>(defaultFilters);
    const [draft, setDraft] = useState<FilterState>(defaultFilters);

    useEffect(() => {
        const saved = loadFilters();
        const params = new URLSearchParams(window.location.search);
        setFilters(saved);
        setDraft(saved);
        setCategory(saved.category);
        setSearch(params.get("q") || "");
        if (params.get("type") === "donate") setKind("Donate");
        if (params.get("type") === "sell") setKind("Buy");
        if (params.get("type") === "exchange") setKind("Exchange");
    }, []);

    const results = useMemo(() => {
        let items = available.filter(item => !item.is_paused && !paused.includes(item.id))
            .filter(item => `${item.title} ${item.description} ${item.seller} ${item.category}`.toLowerCase().includes(search.toLowerCase()))
            .filter(item => category === "All" || item.category === category)
            .filter(item => kind === "All" || (kind === "Buy" && item.type === "sell") || (kind === "Donate" && item.type === "donate") || (kind === "Exchange" && item.type === "exchange"))
            .filter(item => (filters.buying && item.type === "sell") || (filters.donating && item.type === "donate") || (filters.exchanging && item.type === "exchange"))
            .filter(item => item.price >= filters.min && item.price <= filters.max)
            .filter(item => filters.condition === "Any" || item.condition === filters.condition)
            .filter(item => filters.pickup === "Anywhere on UM campus" || item.location.toLowerCase().includes(filters.pickup.toLowerCase()));
        if (filters.sort === "Lowest price") items = [...items].sort((a, b) => a.price - b.price);
        if (filters.sort === "Highest price") items = [...items].sort((a, b) => b.price - a.price);
        if (filters.sort === "Newest") items = [...items].reverse();
        if (filters.sort === "Best match") items = [...items].sort((a, b) => Number(Boolean(b.is_boosted)) - Number(Boolean(a.is_boosted)));
        return items;
    }, [available, paused, search, category, kind, filters]);

    const apply = () => {
        setFilters(draft);
        sessionStorage.setItem(filterKey, JSON.stringify({ ...draft, category }));
    };

    const reset = () => {
        setSearch("");
        setCategory("All");
        setKind("All");
        setDraft(defaultFilters);
        setFilters(defaultFilters);
        sessionStorage.removeItem(filterKey);
    };

    // Show actual active boosts only, and respect the current search/filter choices.
    const promoted = available.find(item => item.is_boosted && results.some(result => result.id === item.id));
    const gridResults = promoted ? results.filter(item => item.id !== promoted.id) : results;

    return <Shell title="Explore" current="/explore" className={`explore-redesign ${styles.page}`}>
        <div className="page-crumb">UMLoop / Explore</div>
        <div className="heading-row">
            <div><h1>The campus has good things.</h1><p>Books, tech, fashion, dorm and textile finds — all in one place.</p></div>
        </div>
        <div className="explore-categories">
            <div className="chip-row">{CATEGORIES.map(value => <Chip key={value} active={category === value} onClick={() => setCategory(value)}>{value === "All" ? "All categories" : value}</Chip>)}<Link href="/recycle" className="chip">Recyclable</Link></div>
            <small>Universiti Malaya · Campus marketplace</small>
        </div>
        <div className="explore-grid-layout">
            <aside className="explore-sidebar white-card">
                <h3>Filter your finds</h3>
                <label className="filter-label" htmlFor="explore-query">Search query</label>
                <div className="filter-input"><Search size={15} /><input id="explore-query" placeholder="Campus essentials" value={search} onChange={e => setSearch(e.target.value)} />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={14} /></button>}</div>
                <label className="filter-label">Listing type</label>
                <div className="chip-row filter-type">{["All", "Buy", "Donate", "Exchange"].map(value => <Chip key={value} active={kind === value} onClick={() => setKind(value)}>{value}</Chip>)}</div>
                <label className="filter-label">Price range (RM)</label>
                <div className="filter-minmax">
                    <Field label="Minimum">
                        <input
                            type="number"
                            min="0"
                            step="1"
                            placeholder="0"
                            value={draft.min}
                            onChange={e =>
                                setDraft(previous => ({
                                    ...previous,
                                    min: Math.max(0, Number(e.target.value))
                                }))
                            }
                        />
                    </Field>

                    <Field label="Maximum">
                        <input
                            type="number"
                            min="0"
                            step="1"
                            placeholder="9999"
                            value={draft.max}
                            onChange={e =>
                                setDraft(previous => ({
                                    ...previous,
                                    max: Math.max(0, Number(e.target.value))
                                }))
                            }
                        />
                    </Field>
                </div>

                {draft.min > draft.max && (
                    <p role="alert" className="aside-muted">
                        Minimum price cannot exceed maximum price.
                    </p>
                )}
                <label className="filter-label" htmlFor="condition-filter">Condition</label>
                <select id="condition-filter" value={draft.condition} onChange={e => setDraft(value => ({ ...value, condition: e.target.value }))}>
                    <option value="Any">Any condition</option><option value="Like new">Like new</option><option value="Good">Good condition</option><option value="Gently used">Gently used</option>
                </select>
                <label className="filter-label" htmlFor="pickup-filter">Pickup location</label>
                <select id="pickup-filter" value={draft.pickup} onChange={e => setDraft(value => ({ ...value, pickup: e.target.value }))}>
                    <option>Anywhere on UM campus</option><option>Central Library</option><option>Faculty of Science</option>
                </select>
                <button className="primary-button" onClick={apply}>Apply filters</button>
                <button className="plain-button" onClick={reset}>Reset all filters</button>
                <p className="aside-muted">Meet in a public campus space. Keep your student email private.</p>
            </aside>
            <section className="explore-results">
                <div className="results-toolbar"><b>{results.length} campus finds</b><label><SlidersHorizontal size={15} /><select aria-label="Sort listings" value={filters.sort} onChange={event => { const next = { ...filters, sort: event.target.value }; setFilters(next); setDraft(next); }}><option>Best match</option><option>Lowest price</option><option>Highest price</option><option>Newest</option></select></label></div>
                {promoted && <div className="promoted-row white-card">
                    <Link href={`/item/${promoted.id}`}><img src={promoted.image} alt={promoted.title} /></Link>
                    <div><b>{promoted.title}</b><strong>{money(promoted.price)}</strong><small>{promoted.condition} · {promoted.seller}</small></div>
                    <div className="promoted-note"><span>Promoted</span><small>Paid placement · Same campus, a little more visibility.</small></div>
                    <Link href={`/item/${promoted.id}`} className="outline-action">View listing <ArrowRight size={15} /></Link>
                </div>}
                {gridResults.length ? <div className="items-grid">{gridResults.map(item => <ItemCard item={item} key={item.id} />)}</div> : !promoted ? <Empty icon={Search} title="No finds with these filters" subtitle="Try another keyword or reset the filters." action={<button className="outline-action" onClick={reset}>Reset filters</button>} /> : null}
                <div className="explore-bottom"><span>You’re all caught up with these campus finds.</span><Link href="/wanted/new" className="outline-action">Post a Wanted request</Link></div>
            </section>
        </div>
    </Shell>;
}
