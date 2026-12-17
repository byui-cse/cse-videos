import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { smartQuotes } from "../lib/html.js";
import { CONTACT_EMAIL } from "../lib/pages/layout.js";
import { instagramCode } from "../lib/videos.js";
import { startSite, tagNames, videos } from "./helpers.mjs";

let site;
before(async () => { site = await startSite(); });
after(async () => { await site?.close(); });

const sample = videos.find((item) => item.instagram && !item.series);
const seriesParts = videos.filter((item) => item.series === "career-quest").sort((a, b) => a.part - b.part);

test("clicking a video card opens the in-page modal, plays the embed, copies the shareable /videos/ URL, and restores focus on close", async (t) => {
    const { page } = await site.page(t, { viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    await page.addInitScript(() => {
        window.violations = [];
        document.addEventListener("securitypolicyviolation", (event) => {
            window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
        });
    });

    await page.goto("/");
    const cardLink = page.locator(`[data-video-list] > li[data-id="${sample.id}"] .tile__link`);
    await cardLink.click();

    const modal = page.locator("[data-video-modal]");
    await modal.waitFor({ state: "visible" });
    assert.equal(new URL(page.url()).pathname, "/");
    assert.equal(new URL(page.url()).searchParams.get("v"), sample.id);
    assert.equal(await modal.locator(".video-modal__title").textContent(), sample.title);

    const frame = modal.locator("iframe");
    const embed = new URL(await frame.getAttribute("src"));
    assert.equal(embed.hostname, "www.instagram.com");
    assert.equal(embed.pathname, `/p/${instagramCode(sample.instagram)}/embed/`);

    // Copy link inside modal always copies the canonical /videos/<id>/ share page.
    await modal.locator("[data-modal-copy]").click();
    await page.waitForFunction(() => document.querySelector("[data-modal-copy]")?.textContent === "Link copied");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${site.origin}/videos/${sample.id}/`);

    // Escape closes modal, removes iframe, clears ?v=, and restores focus to the card link.
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "hidden" });
    assert.equal(await modal.locator("iframe").count(), 0);
    assert.equal(new URL(page.url()).searchParams.has("v"), false);
    assert.equal(await cardLink.evaluate((node) => node === document.activeElement), true);
    assert.deepEqual(await page.evaluate(() => window.violations), []);
});

test("hero showcase reels, Career Quest steps, topic chips, deep-linked ?v=, and browser Back all work in the modal", async (t) => {
    const { page } = await site.page(t, { viewport: { width: 1440, height: 900 } });
    await page.goto("/");

    // Open from hero showcase reel and close with browser Back.
    await page.locator("[data-showcase] .showcase__link").first().click();
    const modal = page.locator("[data-video-modal]");
    await modal.waitFor({ state: "visible" });
    assert.ok(new URL(page.url()).searchParams.get("v"));
    await page.goBack();
    await modal.waitFor({ state: "hidden" });
    assert.equal(new URL(page.url()).searchParams.has("v"), false);

    // Open Career Quest Part 1 from the series band and step to Part 2 inside the modal.
    await page.locator(".quest__actions a.button").click();
    await modal.waitFor({ state: "visible" });
    assert.equal(new URL(page.url()).searchParams.get("v"), seriesParts[0].id);
    await modal.getByRole("button", { name: "Next: Part 2" }).click();
    assert.equal(new URL(page.url()).searchParams.get("v"), seriesParts[1].id);
    assert.equal(await modal.getByRole("button", { name: "Previous: Part 1" }).isVisible(), true);

    // Clicking a topic chip inside the modal closes it and filters the home catalog.
    const topicSlug = seriesParts[1].tags.find((slug) => slug !== "career-quest") ?? "career-quest";
    await modal.locator(`[data-modal-topic="${topicSlug}"]`).click();
    await modal.waitFor({ state: "hidden" });
    assert.equal(new URL(page.url()).searchParams.get("topic"), topicSlug);
    assert.equal(new URL(page.url()).searchParams.has("v"), false);
    assert.equal(await page.locator("#listing-heading").textContent(), tagNames[topicSlug]);

    // Deep-linking /?v=<id> opens the modal directly on load.
    await page.goto(`/?v=${sample.id}`);
    await modal.waitFor({ state: "visible" });
    assert.equal(await modal.locator(".video-modal__title").textContent(), sample.title);
    await modal.locator("[data-modal-close]").click();
    await modal.waitFor({ state: "hidden" });
    assert.equal(new URL(page.url()).searchParams.has("v"), false);
});

test("Instagram MEASURE messages resize the modal player cleanly", async (t) => {
    const { page, context } = await site.page(t, { viewport: { width: 1440, height: 900 } });
    await context.route("https://www.instagram.com/**", (route) => route.fulfill({
        contentType: "text/html",
        body: '<script>parent.postMessage(JSON.stringify({ type: "MEASURE", details: { height: 612 } }), "*");</script>'
    }));
    await page.goto("/");
    await page.locator(`[data-video-list] > li[data-id="${sample.id}"] .tile__link`).click();
    await page.waitForFunction(() => document.querySelector(".modal-player")?.dataset.state === "ready");
    assert.equal(await page.locator(".modal-player__iframe").evaluate((node) => node.style.height), "612px");
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    test(`the open video modal fits with no horizontal overflow at ${viewport.width}x${viewport.height}`, async (t) => {
        const { page } = await site.page(t, { viewport });
        await page.goto(`/?v=${sample.id}`);
        const modal = page.locator("[data-video-modal]");
        await modal.waitFor({ state: "visible" });
        await page.evaluate(() => document.fonts.ready);
        const fit = await modal.evaluate((node) => {
            const box = node.getBoundingClientRect();
            const layout = node.querySelector(".video-modal__layout");
            return {
                withinViewport: box.left >= 0 && box.right <= innerWidth + 1 && box.height <= innerHeight + 1,
                noInnerOverflow: layout.scrollWidth <= layout.clientWidth + 1,
                noPageOverflow: document.documentElement.scrollWidth <= innerWidth
            };
        });
        assert.deepEqual(fit, { withinViewport: true, noInnerOverflow: true, noPageOverflow: true });
    });
}

test("without JavaScript clicking a video card opens its static video page", async (t) => {
    const { page } = await site.page(t, { javaScriptEnabled: false });
    await page.goto("/");
    await page.locator(`[data-video-list] > li[data-id="${sample.id}"] .tile__link`).click();
    await page.waitForURL(`**/videos/${sample.id}/`);
    assert.equal(await page.getByRole("heading", { level: 1 }).textContent(), smartQuotes(sample.title));
});

test("the Be in a video contact form validates, builds a mailto draft without CSP errors, and copies the message or email", async (t) => {
    const { page } = await site.page(t, { viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    await page.addInitScript(() => {
        window.violations = [];
        window.launchedHref = null;
        document.addEventListener("securitypolicyviolation", (event) => {
            window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
        });
        // Prevent the OS mail app from opening during automated testing while recording the mailto URL.
        document.addEventListener("click", (event) => {
            const anchor = event.target instanceof Element ? event.target.closest('a[href^="mailto:"]') : null;
            if (anchor) {
                window.launchedHref = anchor.getAttribute("href");
                event.preventDefault();
            }
        });
    });

    await page.goto("/contact/");
    await page.evaluate(() => document.fonts.ready);

    // Submitting empty shows validation feedback and focuses Name.
    await page.getByRole("button", { name: "Open email to send" }).click();
    const feedback = page.locator("[data-contact-feedback]");
    assert.equal(await feedback.isVisible(), true);
    assert.equal(await feedback.getAttribute("data-kind"), "error");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "pitch-name");

    // Fill out the pitch form cleanly.
    await page.getByLabel(/Your name/).fill("Jordan Taylor");
    await page.getByLabel(/Major and year/).fill("Computer Science, Junior");
    await page.getByLabel(/Internship experience/).check();
    await page.getByLabel(/Tell us about it/).fill("Spent the summer interning on a cloud platform team and want to share resume tips.");

    // Submit triggers encoded mailto:mac21048@byui.edu with zero CSP violations.
    await page.getByRole("button", { name: "Open email to send" }).click();
    assert.equal(await feedback.getAttribute("data-kind"), "success");
    const launched = await page.evaluate(() => window.launchedHref);
    assert.ok(launched && launched.startsWith(`mailto:${CONTACT_EMAIL}?subject=`), String(launched));
    const parsed = new URL(launched);
    assert.equal(parsed.pathname, CONTACT_EMAIL);
    assert.match(parsed.searchParams.get("subject"), /Internship experience \(Jordan Taylor\)/);
    assert.match(parsed.searchParams.get("body"), /Computer Science, Junior/);
    assert.match(parsed.searchParams.get("body"), /cloud platform team/);

    // Copy message writes full email text to clipboard.
    await page.locator("[data-copy-pitch]").click();
    await page.waitForFunction(() => document.querySelector("[data-copy-pitch]")?.textContent === "Message copied");
    const copiedMessage = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copiedMessage, new RegExp(`^To: ${CONTACT_EMAIL}`));
    assert.match(copiedMessage, /Name: Jordan Taylor/);

    // Copy email writes recipient email directly.
    await page.locator("[data-copy-email]").click();
    await page.waitForFunction(() => document.querySelector("[data-copy-email]")?.textContent === "Email copied");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), CONTACT_EMAIL);

    assert.deepEqual(await page.evaluate(() => window.violations), []);
});

test("without JavaScript the contact page still gives a direct mailto link and hides the JS form", async (t) => {
    const { page } = await site.page(t, { javaScriptEnabled: false });
    await page.goto("/contact/");
    assert.equal(await page.locator("[data-contact-form]").isVisible(), false);
    const direct = page.locator(`.contact-form__direct a[href^="mailto:${CONTACT_EMAIL}"]`);
    assert.equal(await direct.isVisible(), true);
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    for (const colorScheme of ["light", "dark"]) {
        test(`the contact page has no horizontal overflow and keeps 44 px controls at ${viewport.width}x${viewport.height} (${colorScheme})`, async (t) => {
            const { page } = await site.page(t, { viewport, colorScheme });
            await page.goto("/contact/");
            await page.evaluate(() => document.fonts.ready);
            const check = await page.evaluate(() => {
                const small = [...document.querySelectorAll(".contact button, .contact input[type='text'], .contact textarea")]
                    .filter((node) => node.getClientRects().length > 0 && node.getBoundingClientRect().height < 44)
                    .map((node) => `${node.tagName}:${Math.round(node.getBoundingClientRect().height)}`);
                return {
                    overflow: document.documentElement.scrollWidth > innerWidth,
                    small
                };
            });
            assert.deepEqual(check, { overflow: false, small: [] });
        });
    }
}
