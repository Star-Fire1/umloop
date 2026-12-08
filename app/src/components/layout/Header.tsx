"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { type ReactNode } from "react";
import { Brand } from "@/components/ui/Brand";

// Use an explicit back link when provided; otherwise use browser history.
export function Header({ title, back, kind = "back", onSearch, action }: {
    title: string;
    back?: string;
    kind?: "back" | "brand";
    onSearch?: () => void;
    action?: ReactNode
}) {

    const router = useRouter();
    return <header className="top-header">
        <div className="header-left">
            {kind === "brand" ? <Brand compact /> : <button
                type="button"
                aria-label="Go back"
                className="header-round"
                onClick={() => back ? router.push(back) : router.back()}
            >
                <ArrowLeft size={21} />
            </button>}
            <span className="header-title">
                {title}
            </span>
        </div>
        <div className="header-action">
            {action || <button
                aria-label="Search"
                className="header-round"
                onClick={onSearch || (() => router.push('/explore'))}
            >
                <Search size={21} />
            </button>}
        </div>
    </header>
}
