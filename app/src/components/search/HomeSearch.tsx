"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

export function HomeSearch({ desktop = false }: { desktop?: boolean }) {
    const router = useRouter();
    const [value, setValue] = useState("");

    // Pass the search text to Explore through the URL.
    const submit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const query = value.trim();
        router.push(query ? `/explore?q=${encodeURIComponent(query)}` : "/explore");
    };

    return <form
        role="search"
        className={`header-search ${desktop ? "home-desktop-search" : ""}`}
        onSubmit={submit}
    >
        <button type="submit" aria-label="Search listings">
            <Search size={19} />
        </button>
        <input
            type="search"
            value={value}
            onChange={event => setValue(event.target.value)}
            aria-label="Search campus listings"
            placeholder=""
        />
    </form>;
}
