
"use client";

import { useRouter } from "next/navigation";
import {
    useEffect,
    useRef,
    useState,
    type FormEvent
} from "react";
import {
    ArrowRight,
    Camera,
    Gift,
    MapPin,
    ShieldCheck,
    X
} from "lucide-react";

import { useMarket } from "@/lib/store";
import { useApi } from "@/lib/api/http";
import { marketplaceApi } from "@/lib/api/marketplace";
import { type Category, type Listing } from "@/lib/data";
import { Chip } from "@/components/ui/Chip";
import { Field } from "@/components/ui/Field";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Shell } from "@/components/layout/Shell";

const MAX_PHOTOS = 6;
const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_SINGLE_IMAGE_BYTES = 700 * 1024;
const MAX_TOTAL_IMAGES_BYTES = 900 * 1024;
const TARGET_PER_IMAGE_BYTES = 120 * 1024;

const estimateDataUrlBytes = (dataUrl: string) => dataUrl.length;

const estimateDocImageBytes = (list: string[]) =>
    list.length === 0
        ? 0
        : list.reduce(
            (sum, src) => sum + estimateDataUrlBytes(src),
            0
        ) + estimateDataUrlBytes(list[0]);

const readFileAsDataUrl = (
    file: File
): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            if (typeof reader.result === "string") {
                resolve(reader.result);
            } else {
                reject(new Error("Invalid file data"));
            }
        };

        reader.onerror = () =>
            reject(reader.error || new Error("File read failed"));

        reader.readAsDataURL(file);
    });

const loadImageElement = (
    src: string
): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
        const img = new window.Image();

        img.onload = () => resolve(img);
        img.onerror = () =>
            reject(new Error("Image decode failed"));

        img.src = src;
    });

const compressImageToBudget = (
    img: HTMLImageElement,
    targetBytes: number
): string | null => {
    const maxDims = [1200, 900, 720, 560];
    const qualities = [0.72, 0.56, 0.42];

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    if (!ctx) return null;

    let best = "";
    let bestBytes = Number.POSITIVE_INFINITY;

    for (const maxDim of maxDims) {
        const scale = Math.min(
            1,
            maxDim / Math.max(img.width, img.height)
        );

        canvas.width = Math.max(
            1,
            Math.round(img.width * scale)
        );

        canvas.height = Math.max(
            1,
            Math.round(img.height * scale)
        );

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(
            img,
            0,
            0,
            canvas.width,
            canvas.height
        );

        for (const q of qualities) {
            const candidate = canvas.toDataURL(
                "image/jpeg",
                q
            );

            const bytes = estimateDataUrlBytes(candidate);

            if (bytes < bestBytes) {
                best = candidate;
                bestBytes = bytes;
            }

            if (bytes <= targetBytes) {
                return candidate;
            }
        }
    }

    return best || null;
};

export function ListingEditor({
    editId
}: {
    editId?: string;
}) {
    const router = useRouter();

    const {
        listings,
        addListing,
        updateListing,
        profile,
        inform
    } = useMarket();

    // BUG-83: Fetch the full listing rather than using the
    // feed's incomplete photo array.
    const [fullExisting, setFullExisting] =
        useState<Listing | null>(null);

    const [loadedId, setLoadedId] =
        useState<string | null>(null);

    const [loadingExisting, setLoadingExisting] =
        useState(Boolean(editId && useApi));

    const [loadError, setLoadError] =
        useState<string | null>(null);

    const loadedFormId = useRef<string | null>(null);

    const feedExisting = editId
        ? listings.find(listing => listing.id === editId)
        : null;

    const existing =
        useApi && editId
            ? loadedId === editId
                ? fullExisting
                : null
            : feedExisting;

    const [images, setImages] = useState<string[]>(
        editId
            ? []
            : useApi
              ? []
              : ["/images/desk.jpg"]
    );

    const imagesRef = useRef<string[]>(images);

    const [type, setType] = useState<
        "sell" | "donate" | "exchange"
    >(existing?.type || "sell");

    const [title, setTitle] = useState(
        existing?.title ||
        (useApi ? "" : "Foldable study table")
    );

    const [price, setPrice] = useState(
        String(existing?.price ?? (useApi ? "" : 45))
    );

    const [condition, setCondition] = useState<
        "Like new" | "Good" | "Gently used"
    >(existing?.condition || "Good");

    const [category, setCategory] = useState<Category>(
        existing?.category || "Dorm"
    );

    const [description, setDescription] = useState(
        existing?.description ||
        (
            useApi
                ? ""
                : "Compact foldable table, great for a small room. Sturdy legs and a few light marks on the top. Selling as I’m rearranging my study space."
        )
    );

    const [pickup, setPickup] = useState(
        existing?.location || "Central Library"
    );

    const fileInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        imagesRef.current = images;
    }, [images]);

    // BUG-83: Load all photos before allowing an edit.
    // A failed API call must not trigger a save with only
    // the cover photo.
    useEffect(() => {
        if (!editId || !useApi) return;

        let active = true;

        loadedFormId.current = null;
        setLoadingExisting(true);
        setLoadError(null);
        setLoadedId(null);
        setFullExisting(null);

        void marketplaceApi
            .getListing(editId)
            .then(result => {
                if (!active) return;

                if (!result.owner) {
                    setLoadError(
                        "Only the listing owner can edit this item."
                    );
                    return;
                }

                setFullExisting(result);
                setLoadedId(editId);
            })
            .catch(() => {
                if (active) {
                    setLoadError(
                        "Could not load all listing photos. No changes were made. Please retry."
                    );
                }
            })
            .finally(() => {
                if (active) {
                    setLoadingExisting(false);
                }
            });

        return () => {
            active = false;
        };
    }, [editId]);

    // Fill in the form only once, using the full listing.
    // Do not overwrite changes if the feed refreshes.
    useEffect(() => {
        if (
            !editId ||
            !existing ||
            loadedFormId.current === editId
        ) {
            return;
        }

        loadedFormId.current = editId;

        const nextImages = [
            ...new Set(
                (
                    existing.images?.length
                        ? existing.images
                        : [existing.image]
                ).filter(Boolean)
            )
        ];

        imagesRef.current = nextImages;
        setImages(nextImages);
        setType(existing.type);
        setTitle(existing.title);
        setPrice(String(existing.price));
        setCondition(existing.condition);
        setCategory(existing.category);
        setDescription(existing.description);
        setPickup(existing.location);
    }, [editId, existing]);

    const [submitting, setSubmitting] = useState(false);

    // Restore drafts only when creating a new listing.
    useEffect(() => {
        if (editId) return;

        try {
            const val = localStorage.getItem(
                "umloop-sell-draft"
            );

            if (val) {
                const draft = JSON.parse(val);

                setType(draft.type);
                setTitle(draft.title);
                setPrice(draft.price);
                setCondition(draft.condition);
                setCategory(draft.category);
                setDescription(draft.description);
                setPickup(draft.pickup);
            }
        } catch {
            // Ignore invalid saved drafts.
        }
    }, [editId]);

    // Add photos without duplicating an existing image.
    const addPhotos = async (
        files: FileList | null
    ) => {
        if (!files) return;

        const selectedFiles = Array.from(files);
        const remaining =
            MAX_PHOTOS - imagesRef.current.length;

        if (remaining <= 0) {
            inform(
                `You can upload up to ${MAX_PHOTOS} photos per listing.`
            );
            return;
        }

        for (const f of selectedFiles.slice(0, remaining)) {
            if (!f.type.startsWith("image/")) {
                inform(
                    "Please choose a valid image file (JPEG, PNG, WebP, or GIF)."
                );
                continue;
            }

            if (f.size > MAX_INPUT_BYTES) {
                inform("Choose images smaller than 5 MB.");
                continue;
            }

            let compressed: string | null = null;

            try {
                const dataUrl = await readFileAsDataUrl(f);
                const img = await loadImageElement(dataUrl);

                compressed = compressImageToBudget(
                    img,
                    TARGET_PER_IMAGE_BYTES
                );
            } catch {
                inform(
                    "Could not process this image. Try another photo."
                );
                continue;
            }

            if (!compressed) {
                inform(
                    "Could not process this image. Try another photo."
                );
                continue;
            }

            if (imagesRef.current.length >= MAX_PHOTOS) {
                break;
            }

            if (imagesRef.current.includes(compressed)) {
                inform("That photo is already added.");
                continue;
            }

            const nextBytes =
                estimateDataUrlBytes(compressed);

            if (nextBytes > MAX_SINGLE_IMAGE_BYTES) {
                inform(
                    "Photo is still larger than 700 KB after compression. Try a smaller photo."
                );
                continue;
            }

            const nextImages = [
                ...imagesRef.current,
                compressed
            ].slice(0, MAX_PHOTOS);

            if (
                estimateDocImageBytes(nextImages) >
                MAX_TOTAL_IMAGES_BYTES
            ) {
                inform(
                    "Total photo size exceeds the listing limit (950 KB). Remove a photo or use a smaller one."
                );
                continue;
            }

            imagesRef.current = nextImages;
            setImages(nextImages);
        }
    };

    const saveDraft = () => {
        localStorage.setItem(
            "umloop-sell-draft",
            JSON.stringify({
                type,
                title,
                price,
                condition,
                category,
                description,
                pickup
            })
        );

        inform("Draft saved on this device.");
    };

    const publish = async (e: FormEvent) => {
        e.preventDefault();

        if (submitting) return;

        // BUG-83: Block saves if full photo data is missing.
        if (
            editId &&
            (
                !existing ||
                loadingExisting ||
                loadError ||
                loadedFormId.current !== editId
            )
        ) {
            inform(
                "Listing photos have not loaded. No changes were saved."
            );
            return;
        }

        if (!title.trim() || !description.trim()) {
            inform("Add a title and description first.");
            return;
        }

        if (
            type === "sell" &&
            (
                Number(price) <= 0 ||
                !Number.isFinite(Number(price))
            )
        ) {
            inform("Enter a valid price in RM.");
            return;
        }

        if (useApi && images.length === 0) {
            inform("Add a photo of the item.");
            return;
        }

        if (
            estimateDocImageBytes(images) >
            MAX_TOTAL_IMAGES_BYTES
        ) {
            inform(
                "Total photo size exceeds the listing limit (950 KB). Remove a photo or use a smaller one."
            );
            return;
        }

        const id =
            existing?.id || `listing-${Date.now()}`;

        const listing: Listing = {
            id,
            title: title.trim(),
            type,
            price:
                type === "donate" || type === "exchange"
                    ? 0
                    : Number(price),
            condition,
            category,
            description: description.trim(),
            location: pickup,
            seller: profile.name,
            tagline:
                type === "donate"
                    ? "A little good, passed on"
                    : type === "exchange"
                      ? "Open to a fair swap"
                      : "Ready for a new home",
            image: images[0] || "/images/desk.jpg",
            images,
            owner: true,
            owner_email: profile.email,
            status: existing?.status ?? "Available",
            reuse_category:
                existing?.type === type &&
                existing.reuse_category
                    ? existing.reuse_category
                    : type === "donate"
                      ? "Donation"
                      : type === "exchange"
                        ? "Exchange"
                        : "Affordable Resale",
            is_test: !useApi
        };

        setSubmitting(true);

        try {
            const saved = existing
                ? await updateListing(id, listing)
                : await addListing(listing);

            if (!saved) return;

            localStorage.removeItem("umloop-sell-draft");

            sessionStorage.setItem(
                "umloop-last-listing",
                existing
                    ? id
                    : typeof saved === "object"
                      ? saved.id
                      : id
            );

            router.push("/sell/success");
        } finally {
            setSubmitting(false);
        }
    };

    if (
        editId &&
        useApi &&
        (loadingExisting || !existing)
    ) {
        return (
            <Shell title="Edit listing" back="/activity">
                <p role="status">
                    {loadError ||
                        "Loading the full listing and all its photos..."}
                </p>

                {loadError && (
                    <button
                        type="button"
                        className="outline-action"
                        onClick={() =>
                            router.push("/activity")
                        }
                    >
                        Return to My activity
                    </button>
                )}
            </Shell>
        );
    }

    if (editId && existing && !existing.owner) {
        return (
            <Shell title="Edit listing" back="/activity">
                <p>
                    Only the owner can edit this listing.
                </p>
            </Shell>
        );
    }

    return (
        <Shell
            title={editId ? "Edit listing" : "Post an item"}
            back={editId ? "/activity" : "/home"}
            action={
                <button
                    type="button"
                    className="header-round"
                    aria-label="Close"
                    onClick={() => router.push("/activity")}
                >
                    <X size={20} />
                </button>
            }
            fixedAction={
                <PrimaryButton
                    type="submit"
                    disabled={
                        submitting ||
                        Boolean(editId && !existing)
                    }
                    onClick={() =>
                        (
                            document.getElementById(
                                "listing-form"
                            ) as HTMLFormElement | null
                        )?.requestSubmit()
                    }
                >
                    {editId
                        ? "Save changes"
                        : "Publish listing"}
                    <ArrowRight size={18} />
                </PrimaryButton>
            }
        >
            <form id="listing-form" onSubmit={publish}>
                <div className="form-eyebrow">
                    <span>
                        A new home for your pre-loved things.
                    </span>

                    <button
                        type="button"
                        className="text-link"
                        onClick={saveDraft}
                    >
                        Save draft
                    </button>
                </div>

                <SectionTitle
                    action={`${images.length} of ${MAX_PHOTOS} added`}
                >
                    Photos
                </SectionTitle>

                <input
                    className="hidden-input"
                    type="file"
                    accept="image/*"
                    multiple
                    ref={fileInput}
                    onChange={e => {
                        void addPhotos(e.target.files);
                        e.target.value = "";
                    }}
                />

                <div className="photo-uploader">
                    {images.map((src, i) => (
                        <div
                            className="uploaded-photo"
                            key={i}
                        >
                            <img
                                src={src}
                                alt={`Photo ${i + 1}`}
                            />

                            <button
                                type="button"
                                aria-label={`Remove photo ${i + 1}`}
                                onClick={() => {
                                    const next =
                                        imagesRef.current.filter(
                                            (_, j) => j !== i
                                        );

                                    imagesRef.current = next;
                                    setImages(next);
                                }}
                            >
                                <X size={15} />
                            </button>
                        </div>
                    ))}

                    {images.length < MAX_PHOTOS && (
                        <button
                            type="button"
                            className="upload-placeholder"
                            onClick={() =>
                                fileInput.current?.click()
                            }
                        >
                            <Camera size={25} />
                            Add photo
                        </button>
                    )}
                </div>

                <small className="helper">
                    Show the whole item and any wear.
                    First photo is the cover.
                </small>

                <div className="form-section">
                    <h3>
                        How would you like to loop it?
                    </h3>

                    <div className="chip-row">
                        <Chip
                            active={type === "sell"}
                            onClick={() => setType("sell")}
                        >
                            Buy / Sell
                        </Chip>

                        <Chip
                            active={type === "donate"}
                            onClick={() => setType("donate")}
                        >
                            <Gift size={16} />
                            Donate
                        </Chip>

                        <Chip
                            active={type === "exchange"}
                            onClick={() =>
                                setType("exchange")
                            }
                        >
                            Exchange
                        </Chip>
                    </div>
                </div>

                <Field label="Item title">
                    <input
                        value={title}
                        onChange={e =>
                            setTitle(e.target.value)
                        }
                        required
                        placeholder="What are you passing on?"
                    />
                </Field>

                <div className="two-fields">
                    {type === "sell" && (
                        <Field label="Price (RM)">
                            <input
                                type="number"
                                value={price}
                                min="1"
                                onChange={e =>
                                    setPrice(e.target.value)
                                }
                                required
                            />
                        </Field>
                    )}

                    <Field label="Condition">
                        <select
                            value={condition}
                            onChange={e =>
                                setCondition(
                                    e.target.value as
                                    "Like new" |
                                    "Good" |
                                    "Gently used"
                                )
                            }
                        >
                            <option value="Like new">
                                Like new
                            </option>
                            <option value="Good">
                                Good condition
                            </option>
                            <option value="Gently used">
                                Gently used
                            </option>
                        </select>
                    </Field>
                </div>

                <Field label="Category">
                    <select
                        value={category}
                        onChange={e =>
                            setCategory(
                                e.target.value as Category
                            )
                        }
                    >
                        <option value="Dorm">
                            Dorm essentials
                        </option>
                        <option value="Books">
                            Books
                        </option>
                        <option value="Tech">
                            Tech
                        </option>
                        <option value="Fashion">
                            Fashion
                        </option>
                        <option value="Textile">
                            Textile
                        </option>
                    </select>
                </Field>

                <Field label="Description">
                    <textarea
                        rows={5}
                        value={description}
                        onChange={e =>
                            setDescription(e.target.value)
                        }
                        placeholder="Tell students about the item and its condition."
                        required
                    />
                </Field>

                <Field label="Campus pickup">
                    <div className="input-icon">
                        <MapPin size={19} />

                        <select
                            value={pickup}
                            onChange={e =>
                                setPickup(e.target.value)
                            }
                        >
                            <option>Central Library</option>
                            <option>Campus library</option>
                            <option>Faculty of Science</option>
                            <option>Student Union</option>
                            <option>Agree in chat</option>
                        </select>
                    </div>

                    <small>
                        Choose a public space on campus.
                    </small>
                </Field>

                <div className="safety-inline">
                    <ShieldCheck size={20} />
                    Arrange handovers in a public place on campus.
                </div>
            </form>
        </Shell>
    );
}
