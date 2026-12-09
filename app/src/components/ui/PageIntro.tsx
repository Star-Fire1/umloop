"use client";

import { type ReactNode } from "react";

// Shared heading and short page description.
export function PageIntro({ title, subtitle, children }: {
    title: string;
    subtitle?: string;
    children?: ReactNode
}) {
    return <div className="page-intro">
        <h1>
            {title}
        </h1>
        {subtitle && <p>
            {subtitle}
        </p>}
        {children}
    </div>
}
