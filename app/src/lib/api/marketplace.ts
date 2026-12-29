
import { apiRequest, jsonBody } from "./http";
import type {
    Listing,
    PickupRequest,
    Profile,
    Thread,
    Wanted
} from "@/types/marketplace";

// Convert local photo previews into uploaded image URLs.
async function uploadImage(image: string): Promise<string> {
    if (!image.startsWith("data:")) return image;

    const response = await fetch(image);
    const blob = await response.blob();
    const form = new FormData();

    form.append("file", blob, "listing.jpg");

    const uploaded = await apiRequest<{ url: string }>(
        "/uploads/listing-images",
        {
            method: "POST",
            body: form
        }
    );

    return uploaded.url;
}

// BUG-82: Fetch every available page of listings.
//
// The backend returns 20 listings by default.
// It allows up to 30 listings per request.
//
// Fetch pages until all visible listings have been loaded.
// The current backend has an overall 500-record fetch cap.

const LISTINGS_PAGE_SIZE = 30;
const MAX_LISTINGS_FETCH = 500;

async function getAllListings(): Promise<Listing[]> {
    const all: Listing[] = [];
    const seen = new Set<string>();

    for (
        let offset = 0;
        offset < MAX_LISTINGS_FETCH;
        offset += LISTINGS_PAGE_SIZE
    ) {
        const page = await apiRequest<Listing[]>(
            `/listings?limit=${LISTINGS_PAGE_SIZE}&offset=${offset}`
        );

        // Prevent duplicates if a listing changes position
        // while the pages are being loaded.
        for (const listing of page) {
            if (!seen.has(listing.id)) {
                seen.add(listing.id);
                all.push(listing);
            }
        }

        // Fewer than 30 listings means this is the last page.
        if (page.length < LISTINGS_PAGE_SIZE) {
            break;
        }
    }

    return all;
}

// These calls share the HTTP helper and backend URL.
export const marketplaceApi = {
    getProfile: () =>
        apiRequest<Profile>("/me"),

    updateProfile: (input: Partial<Profile>) =>
        apiRequest<Profile>("/me", {
            method: "PATCH",
            body: jsonBody(input)
        }),

    // BUG-82: Load all available listing pages.
    getListings: getAllListings,

    // Upload photos first, then submit listing details.
    createListing: async (input: Listing) => {
        const images = await Promise.all(
            (
                input.images?.length
                    ? input.images
                    : [input.image]
            ).map(uploadImage)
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

    updateListing: async (
        id: string,
        input: Partial<Listing>
    ) => {
        const images = input.images
            ? await Promise.all(
                input.images.map(uploadImage)
            )
            : undefined;

        return apiRequest<Listing>(
            `/listings/${encodeURIComponent(id)}`,
            {
                method: "PATCH",
                body: jsonBody({
                    title: input.title,
                    type: input.type,
                    price: input.price,
                    category: input.category,
                    reuse_category: input.reuse_category,
                    condition: input.condition,
                    image: images?.[0] ??
                        (
                            input.image
                                ? await uploadImage(input.image)
                                : undefined
                        ),
                    images,
                    location: input.location,
                    description: input.description,
                    tagline: input.tagline,
                    is_paused: input.is_paused
                })
            }
        );
    },

    getRequests: () =>
        apiRequest<PickupRequest[]>("/requests/mine"),

    acceptRequest: (id: string) =>
        apiRequest<{
            listing: Listing;
            request: PickupRequest;
        }>(
            `/requests/${encodeURIComponent(id)}/accept`,
            { method: "POST" }
        ),

    rejectRequest: (id: string) =>
        apiRequest<PickupRequest>(
            `/requests/${encodeURIComponent(id)}/reject`,
            { method: "POST" }
        ),

    cancelRequest: (id: string) =>
        apiRequest<{
            listing: Listing;
            request: PickupRequest;
        }>(
            `/requests/${encodeURIComponent(id)}/cancel`,
            { method: "POST" }
        ),

    withdrawListing: (id: string) =>
        apiRequest<Listing>(
            `/listings/${encodeURIComponent(id)}/withdraw`,
            { method: "POST" }
        ),

    resetReservation: (id: string) =>
        apiRequest<Listing>(
            `/listings/${encodeURIComponent(id)}/reset-reservation`,
            { method: "POST" }
        ),

    // The backend assigns the requester.
    createRequest: (input: PickupRequest) =>
        apiRequest<PickupRequest>("/requests", {
            method: "POST",
            body: jsonBody({
                listing_id: input.listingId,
                message: input.message,
                pickup_at: input.pickup_at ?? null,
                pickup_location: input.location
            })
        }),

    confirmHandover: (id: string) =>
        apiRequest<{
            request: PickupRequest;
            listing: Listing;
        }>(
            `/requests/${encodeURIComponent(id)}/confirm-handover`,
            { method: "POST" }
        ),

    getReuseMetrics: () =>
        apiRequest<
            Record<
                "Exchange" |
                "Donation" |
                "Affordable Resale" |
                "Recyclable",
                number
            >
        >("/metrics/reuse"),

    getSaved: () =>
        apiRequest<string[]>("/me/saved"),

    setSaved: (id: string, saved: boolean) =>
        apiRequest<void>(
            `/me/saved/${encodeURIComponent(id)}`,
            {
                method: saved ? "POST" : "DELETE"
            }
        ),

    getThreads: () =>
        apiRequest<Thread[]>("/threads"),

    startThread: (
        listingId: string,
        message = ""
    ) =>
        apiRequest<Thread>("/threads", {
            method: "POST",
            body: jsonBody({ listingId, message })
        }),

    sendMessage: (threadId: string, text: string) =>
        apiRequest<Thread>(
            `/threads/${encodeURIComponent(threadId)}/messages`,
            {
                method: "POST",
                body: jsonBody({ text })
            }
        ),

    readThread: (id: string) =>
        apiRequest<void>(
            `/threads/${encodeURIComponent(id)}/read`,
            { method: "POST" }
        ),

    offerWanted: (
        wantedId: string,
        listingId: string,
        message: string
    ) =>
        apiRequest<Thread>(
            `/wanted/${encodeURIComponent(wantedId)}/offers`,
            {
                method: "POST",
                body: jsonBody({
                    listing_id: listingId,
                    message
                })
            }
        ),

    getWanted: () =>
        apiRequest<Wanted[]>("/wanted"),

    createWanted: (input: Wanted) =>
        apiRequest<Wanted>("/wanted", {
            method: "POST",
            body: jsonBody(input)
        }),

    beginVerification: (email: string) =>
        apiRequest<void>("/auth/otp/request", {
            method: "POST",
            body: jsonBody({ email })
        }),

    verifyEmail: (email: string, code: string) =>
        apiRequest<Profile>("/auth/otp/verify", {
            method: "POST",
            body: jsonBody({ email, code })
        }),

    logout: () =>
        apiRequest<void>("/auth/logout", {
            method: "POST"
        })
};
