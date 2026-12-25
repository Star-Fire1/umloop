export const CATEGORIES = ["All", "Books", "Tech", "Fashion", "Dorm", "Textile"] as const;

export type FilterState = {
    buying: boolean;
    donating: boolean;
    exchanging: boolean;
    category: string;
    min: number;
    max: number;
    condition: string;
    pickup: string;
    sort: string;
    priority: boolean
};

// Starting choices for the Explore filters.
export const defaultFilters: FilterState = {
    buying: true,
    donating: true,
    exchanging: true,
    category: "All",
    min: 0,
    max: 9999, // change to dynamic pricing later so it depends on the most expensive item
    condition: "Any",
    pickup: "Anywhere on UM campus",
    sort: "Best match",
    priority: true
};

export const filterKey = "umloop-search-filters-v2";

// Keep filter choices while moving between Explore and Filter.
export function loadFilters(): FilterState {
    if (typeof window === "undefined") return defaultFilters;
    try {
        return { ...defaultFilters, ...JSON.parse(sessionStorage.getItem(filterKey) || "{}") };
    } catch {
        return defaultFilters;
    }
}
