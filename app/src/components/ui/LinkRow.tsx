"use client";

import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";

// Settings and profile links share one row style.
export function LinkRow({ href, icon: Icon, title, subtitle }: {
    href: string;
    icon: LucideIcon;
    title: string;
    subtitle?: string
}) {
    return <Link href={href} className="profile-menu-row">
        <Icon size={20} />
        <span>
            <strong>
                {title}
            </strong>
            {subtitle && <small>
                {subtitle}
            </small>}
        </span>
        <ChevronRight size={19} />
    </Link>
}
