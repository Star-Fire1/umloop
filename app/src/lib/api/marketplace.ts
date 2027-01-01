
import { apiRequest, ApiError, jsonBody } from "./http";
import type { Listing, PickupRequest, Profile, Thread, Wanted } from "@/types/marketplace";

// The feed has small thumbnail images. Full-sized photos are fetched separately.
async function uploadImage(image: string): Promise<string> {
    if (!image.startsWith("data:")) return image;

    const response = await fetch(image);
    const blob = await response.blob();
    const form = new FormData();
    form.append("file", blob, "listing.jpg");

    const uploaded = await apiRequest<{ url: string }>("/uploads/listing-images", {
        method: "POST",
        body: form
    });
    return uploaded.url;
}

// BUG-82: /listings returns 20 items by default, and allows at most 30 per page.
// Some old listings do not yet have thumbnails. If a large page exceeds Vercel's
// response limit, retry with four records per request instead of losing the feed.
const PAGE_SIZE = 30;
const SAFE_PAGE_SIZE = 4;
const PUBLIC_SCAN_LIMIT = 500; // Current backend scans at most 500 listing records.
const ACCOUNT_SCAN_LIMIT = 3000;

async function getListingPages(path: string, maxItems: number): Promise<Listing[]> {
    const items: Listing[] = [];
    const seen = new Set<string>();
    let offset = 0;
    let limit = PAGE_SIZE;

    while (offset < maxItems) {
        const pageSize = Math.min(limit, maxItems - offset);
        let page: Listing[];

        try {
            page = await apiRequest<Listing[]>(
                `${path}?limit=${pageSize}&offset=${offset}`
            );
        } catch (error) {
            if (
                limit > SAFE_PAGE_SIZE &&
                error instanceof ApiError &&
                [413, 500, 502, 504].includes(error.status)
            ) {
                limit = SAFE_PAGE_SIZE;
                continue;
            }
            throw error;
        }

        if (!Array.isArray(page)) {
            throw new Error(`Unexpected listing response from ${path}.`);
        }

        for (const listing of page) {
            if (!seen.has(listing.id)) {
                seen.add(listing.id);
                items.push(listing);
            }
        }

        offset += page.length;
        if (page.length < pageSize) break;
    }

    return items;
}

async function getAllListings(): Promise<Listing[]> {
    const privateLists = Promise.allSettled([
        getListingPages("/listings/mine", ACCOUNT_SCAN_LIMIT),
        getListingPages("/me/saved/listings", ACCOUNT_SCAN_LIMIT)
    ]);
    const publicListings = await getListingPages("/listings", PUBLIC_SCAN_LIMIT);

    // The new backend exposes these routes to verified students. They restore
    // the owner's closed listings and saved items that are not in the public feed.
    // Guests may get 401/403; that must not prevent public browsing.
    const [mine, saved] = await privateLists;

    const byId = new Map(publicListings.map(listing => [listing.id, listing]));

    if (saved.status === "fulfilled") {
        for (const listing of saved.value) byId.set(listing.id, listing);
    }
    if (mine.status === "fulfilled") {
        for (const listing of mine.value) byId.set(listing.id, listing);
    }

    return [...byId.values()];
}

export const marketplaceApi = {
    getProfile: () => apiRequest<Profile>("/me"),
    updateProfile: (input: Partial<Profile>) => apiRequest<Profile>("/me", {
        method: "PATCH", body: jsonBody(input)
    }),

    // BUG-82: Obtain every page, plus the new /mine and /me/saved/listings routes.
    getListings: getAllListings,

    // BUG-83: Full-resolution images are only on the detail endpoint.
    getListing: (id: string) =>
        apiRequest<Listing>(`/listings/${encodeURIComponent(id)}`),

    createListing: async (input: Listing) => {
        const images = await Promise.all(
            (input.images?.length ? input.images : [input.image]).map(uploadImage)
        );
        return apiRequest<Listing>("/listings", {
            method: "POST",
            body: jsonBody({
                title: input.title,
                type: input.type,
                price: input.price,
                category: input.category,
                reuse_category: input.reuse_category,
                condition: input.condition,
                image: images[0],
                images,
                location: input.location,
                description: input.description,
                tagline: input.tagline
            })
        });
    },

    updateListing: async (id: string, input: Partial<Listing>) => {
        // BUG-83: No 'images' or 'image' means the backend preserves all photos.
        // Only send photos when the user actually added or removed a photo.
        const images = input.images === undefined
            ? undefined
            : await Promise.all(input.images.map(uploadImage));
        const image = images !== undefined
            ? images[0]
            : input.image !== undefined
              ? await uploadImage(input.image)
              : undefined;

        return apiRequest<Listing>(`/listings/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: jsonBody({
                title: input.title,
                type: input.type,
                price: input.price,
                category: input.category,
                reuse_category: input.reuse_category,
                condition: input.condition,
                ...(image !== undefined ? { image } : {}),
                ...(images !== undefined ? { images } : {}),
                location: input.location,
                description: input.description,
                tagline: input.tagline,
                is_paused: input.is_paused
            })
        });
    },

    getRequests: () => apiRequest<PickupRequest[]>("/requests/mine"),
    acceptRequest: (id: string) => apiRequest<{ listing: Listing; request: PickupRequest }>(
        `/requests/${encodeURIComponent(id)}/accept`, { method: "POST" }
    ),
    rejectRequest: (id: string) => apiRequest<PickupRequest>(
        `/requests/${encodeURIComponent(id)}/reject`, { method: "POST" }
    ),
    cancelRequest: (id: string) => apiRequest<{ listing: Listing; request: PickupRequest }>(
        `/requests/${encodeURIComponent(id)}/cancel`, { method: "POST" }
    ),
    withdrawListing: (id: string) => apiRequest<Listing>(
        `/listings/${encodeURIComponent(id)}/withdraw`, { method: "POST" }
    ),
    resetReservation: (id: string) => apiRequest<Listing>(
        `/listings/${encodeURIComponent(id)}/reset-reservation`, { method: "POST" }
    ),
    createRequest: (input: PickupRequest) => apiRequest<PickupRequest>("/requests", {
        method: "POST", body: jsonBody({
            listing_id: input.listingId,
            message: input.message,
            pickup_at: input.pickup_at ?? null,
            pickup_location: input.location
        })
    }),
    confirmHandover: (id: string) => apiRequest<{ request: PickupRequest; listing: Listing }>(
        `/requests/${encodeURIComponent(id)}/confirm-handover`, { method: "POST" }
    ),
    getReuseMetrics: () => apiRequest<Record<"Exchange" | "Donation" | "Affordable Resale" | "Recyclable", number>>(
        "/metrics/reuse"
    ),
    getSaved: () => apiRequest<string[]>("/me/saved"),
    setSaved: (id: string, saved: boolean) => apiRequest<void>(
        `/me/saved/${encodeURIComponent(id)}`,
        { method: saved ? "POST" : "DELETE" }
    ),
    getThreads: () => apiRequest<Thread[]>("/threads"),
    startThread: (listingId: string, message = "") => apiRequest<Thread>("/threads", {
        method: "POST", body: jsonBody({ listingId, message })
    }),
    sendMessage: (threadId: string, text: string) => apiRequest<Thread>(
        `/threads/${encodeURIComponent(threadId)}/messages`,
        { method: "POST", body: jsonBody({ text }) }
    ),
    readThread: (id: string) => apiRequest<void>(
        `/threads/${encodeURIComponent(id)}/read`, { method: "POST" }
    ),
    offerWanted: (wantedId: string, listingId: string, message: string) => apiRequest<Thread>(
        `/wanted/${encodeURIComponent(wantedId)}/offers`,
        { method: "POST", body: jsonBody({ listing_id: listingId, message }) }
    ),
    getWanted: () => apiRequest<Wanted[]>("/wanted"),
    createWanted: (input: Wanted) => apiRequest<Wanted>("/wanted", {
        method: "POST", body: jsonBody(input)
    }),
    beginVerification: (email: string) => apiRequest<void>("/auth/otp/request", {
        method: "POST", body: jsonBody({ email })
    }),
    verifyEmail: (email: string, code: string) => apiRequest<Profile>(
        "/auth/otp/verify", { method: "POST", body: jsonBody({ email, code }) }
    ),
    logout: () => apiRequest<void>("/auth/logout", { method: "POST" })
};
