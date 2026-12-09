import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const read = name => readFileSync(new URL(name, import.meta.url), "utf8");

test("mobile inbox stacks conversation panels without a wide two-column list", () => {
    const css = read("../src/app/inbox/page.module.css");
    assert.match(css, /@media \(max-width: 600px\)/);
    assert.match(css, /:global\(\.conversation-list\)/);
    assert.match(css, /grid-template-columns:\s*minmax\(0, 1fr\)/);
    assert.match(css, /overflow-wrap:\s*anywhere/);
});

test("explore uses the listings available from the shared hook", () => {
    const source = read("../src/app/explore/page.tsx");
    assert.match(source, /const\s*\{\s*available\s*\}\s*=\s*useListings\(\)/);
    assert.match(source, /const promoted = available\.find\(/);
});

test("activity request cards and home actions fit narrow screens", () => {
    const activity = read("../src/app/activity/page.module.css");
    const home = read("../src/app/home/page.module.css");
    assert.match(activity, /@media \(max-width: 600px\)/);
    assert.match(activity, /grid-template-columns:\s*minmax\(0, 1fr\)/);
    assert.match(home, /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
});

test("request chat opens one thread and public profile has the right URL", () => {
    const request = read("../src/app/request/[id]/page.tsx");
    const profile = read("../src/app/profile/page.tsx");
    assert.match(request, /const threadId = chat\?\.id \|\| await ensureThread\(item\.id\)/);
    assert.doesNotMatch(request, /ensureThread\(item\.id\) \?/);
    assert.match(profile, /href=\{`\/student\/\$\{encodeURIComponent\(profile\.name\)\}`\}/);
});

test("listing actions submit through native form validation", () => {
    const editor = read("../src/components/listings/ListingEditor.tsx");
    assert.match(editor, /\.requestSubmit\(\)/);
    assert.doesNotMatch(editor, /dispatchEvent\(new Event\('submit'/);
});
