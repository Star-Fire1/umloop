import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("sign-in remains a two-column layout on desktop", () => {
    const css = source("src/styles/redesign/auth-final.css");
    assert.match(css, /\.auth-screen \.auth-inner\s*\{[^}]*max-width: none;/s);
    assert.match(css, /grid-template-columns: minmax\(0, 1fr\) minmax\(400px, 540px\)/);
    assert.match(css, /@media \(max-width: 790px\)/);
});

test("all account setup steps share the campus photo and layout", () => {
    const frame = source("src/components/auth/AuthFrame.tsx");
    for (const path of ["src/app/page.tsx", "src/app/verify/page.tsx", "src/app/onboarding/page.tsx"]) {
        const page = source(path);
        assert.match(page, /<AuthFrame>/);
        assert.match(page, /<AuthSteps step=\{/);
    }
    assert.match(frame, /role="status"/);
    assert.match(frame, /auth-background/);
});

test("Ctrl+K and Cmd+K focus the header search", () => {
    const header = source("src/components/layout/SiteHeader.tsx");
    assert.match(header, /searchInput\.current\?\.focus\(\)/);
    assert.match(header, /ref=\{searchInput\}/);
});

test("system appearance responds to later OS theme changes", () => {
    const store = source("src/lib/store.tsx");
    assert.match(store, /preference\.addEventListener\("change", applyTheme\)/);
    assert.match(store, /preference\.removeEventListener\("change", applyTheme\)/);
});
