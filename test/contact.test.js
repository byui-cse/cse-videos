import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contactPage, notFoundPage } from "../lib/render.js";
import { MISSING_TOPICS } from "../lib/pages/not-found.js";
import { CONTACT_EMAIL } from "../lib/pages/layout.js";
import { buildPitchMailto, buildPitchMessage } from "../src/js/contact.js";

const video = (id, tags, extra = {}) => ({
    id,
    title: `Video ${id}`,
    instagram: `https://www.instagram.com/reel/${id.toUpperCase()}/`,
    datePosted: "2026-10-01",
    length: "0:30",
    tags,
    ...extra
});

const siteOf = (videos, siteUrl = null) => {
    const counts = new Map();

    for (const item of videos) {
        for (const slug of item.tags) {
            counts.set(slug, (counts.get(slug) ?? 0) + 1);
        }
    }

    return {
        videos,
        tags: [...counts].map(([slug, count]) => ({ slug, name: slug[0].toUpperCase() + slug.slice(1), count })),
        names: {},
        covers: new Map(videos.map((item) => [item.id, { width: 480, height: 750 }])),
        siteUrl
    };
};

describe("contact page", () => {
    it("renders the pitch form, recipient email, copy fallback, and active nav state", () => {
        const page = contactPage(siteOf([video("a", ["projects"])], "https://byui-cse.github.io/cse-videos/"));

        assert.match(page, /<title>Be in a video \| CSE Videos<\/title>/);
        assert.match(page, /<h1 class="page-band__title" id="page-title">Be in a CSE video<\/h1>/);
        assert.match(page, /<a class="site-nav__link" href="\.\.\/contact\/" aria-current="page">Be in a video<\/a>/);
        assert.match(page, new RegExp(`data-recipient="${CONTACT_EMAIL}"`));
        assert.match(page, new RegExp(`mailto:${CONTACT_EMAIL}\\?subject=`));
        assert.match(page, /data-copy-pitch/);
        assert.match(page, new RegExp(`data-copy-email="${CONTACT_EMAIL}"`));
        assert.match(page, /<link rel="canonical" href="https:\/\/byui-cse\.github\.io\/cse-videos\/contact\/">/);
        assert.doesNotMatch(page, /\sstyle=/);
        assert.doesNotMatch(page, /<style/);
    });

    it("formats the pitch message with and without major/year", () => {
        const full = buildPitchMessage({
            name: "  Alex Rivera ",
            major: " Software Engineering, Senior ",
            category: "Student project showcase",
            details: "Built an autonomous rover for robotics lab.\nhttps://example.com/rover"
        });
        assert.equal(full.subject, "CSE Instagram video idea: Student project showcase (Alex Rivera)");
        assert.match(full.body, /Name: Alex Rivera/);
        assert.match(full.body, /Major \/ year: Software Engineering, Senior/);
        assert.match(full.body, /Topic: Student project showcase/);
        assert.match(full.body, /Built an autonomous rover/);

        const minimal = buildPitchMessage({
            name: "Sam Lee",
            category: "Other idea",
            details: "Quick tour of the STC labs."
        });
        assert.doesNotMatch(minimal.body, /Major \/ year:/);
    });

    it("builds a properly URL-encoded mailto address", () => {
        const href = buildPitchMailto({
            recipient: CONTACT_EMAIL,
            name: "A & B",
            major: "CS, Junior",
            category: "Internship experience",
            details: "100% worth sharing?\nLine two"
        });
        assert.ok(href.startsWith(`mailto:${CONTACT_EMAIL}?subject=`));
        const parsed = new URL(href);
        assert.equal(parsed.protocol, "mailto:");
        assert.equal(parsed.pathname, CONTACT_EMAIL);
        assert.equal(parsed.searchParams.get("subject"), "CSE Instagram video idea: Internship experience (A & B)");
        assert.match(parsed.searchParams.get("body"), /100% worth sharing\?\nLine two/);
    });
});

describe("the missing page", () => {
    const videos = Array.from({ length: 12 }, (_, index) => video(`v${index}`, [`topic-${String.fromCharCode(97 + index)}`, ...(index < 6 ? ["popular"] : [])]));
    const site = siteOf(videos, "https://example.org/cse-videos/");

    it("says what happened in the site's words, never calling a topic a tag", () => {
        const page = notFoundPage(site);
        const main = page.slice(page.indexOf("<main"), page.indexOf("</main>"));

        assert.match(page, /<h1 class="missing__title" id="page-title">Page not found<\/h1>/);
        assert.match(main, /This address doesn’t go to a video\./);
        assert.match(page, /<meta name="description" content="This address doesn’t go to a video\.">/);
        assert.doesNotMatch(main.replace(/<[^>]+>/g, " "), /\btags?\b/i);
    });

    it("searches the home page's list from the site's root path, and links home and contact", () => {
        const page = notFoundPage(site);

        assert.match(page, /<form class="search" role="search" action="\/cse-videos\/" method="get" data-needs-js hidden>/);
        assert.match(page, /<label class="visually-hidden" for="missing-search">Search videos<\/label>/);
        assert.match(page, /<input class="search__input" id="missing-search" name="q" type="search"/);
        assert.ok(!page.includes("data-search-input"));
        assert.match(page, /<a class="button button--light" href="\/cse-videos\/">See all videos<\/a>/);
        assert.match(page, /<a class="button button--outline" href="\/cse-videos\/contact\/">Be in a video<\/a>/);
    });

    it("lists the most used topics as home filter chips from the site's root path", () => {
        const page = notFoundPage(site);
        const chips = [...page.matchAll(/<a class="topic-chip" href="([^"]+)">([^<]+)/g)].map((match) => match[1]);

        assert.equal(chips.length, MISSING_TOPICS);
        assert.equal(chips[0], "/cse-videos/?topic=popular");
        assert.ok(chips.every((href) => href.startsWith("/cse-videos/?topic=")));
        assert.match(page, new RegExp(`The ${MISSING_TOPICS} most used of 13 topics\\.`));
        assert.ok(!page.includes("/tags/"));
    });

    it("lists every topic when there are only a few, and none when there are none", () => {
        const few = notFoundPage(siteOf([video("a", ["jobs"]), video("b", ["ai"])]));
        assert.match(few, /All 2 topics, the most used first\./);

        const empty = notFoundPage(siteOf([]));
        assert.ok(!empty.includes('id="topics-title"'));
        assert.match(empty, /Page not found/);
    });
});
