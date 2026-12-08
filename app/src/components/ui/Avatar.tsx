"use client";

import { shortName } from "@/lib/data";

// Use the student's initials when no profile image is stored.
export function Avatar({ name, large = false }: {
    name: string;
    large?: boolean
}) {
    return <span className={large ? "avatar large" : "avatar"}>
        {shortName(name)}
    </span>
}
