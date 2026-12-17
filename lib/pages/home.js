/**
 * The home page: a clean deep-navy hero with headline, unified search bar,
 * and three whole staggered showcase reels; then the All videos catalog with
 * an inline topic filter bar and framed cards; then the featured series band
 * on soft ice-blue ground.
 */
import { html, raw, smartQuotes } from "../html.js";
import { seriesParts } from "../related.js";
import { websiteSchema } from "../seo.js";
import { clock, libraryLine, newestFirst, oneADay, partTitle, plural, popularTags, runningTime, spokenLength } from "../site.js";
import { cardOrder } from "../wall.js";
import { DEPARTMENT_URL, SEARCH_ICON, SITE_NAME, featuredSeries, layout } from "./layout.js";
import { SIZES, copyButton, copyLink, dateTime, picture, sortControl, tile } from "./parts.js";

// On a phone the index opens on 12 videos (six full rows of two).
const PHONE_FOLD = 12;

const SERIES_INTROS = {
    "career-quest": "A job search told as a game"
};

const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

const MONTH_DAY = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

const ARROW = raw('<svg class="arrow-icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>');

const PLAY_ICON = raw('<svg class="play-icon" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 5.2v13.6a1 1 0 0 0 1.52.85l10.8-6.8a1 1 0 0 0 0-1.7L8.52 4.35A1 1 0 0 0 7 5.2z"/></svg>');

// Preferred clean, diverse reels for the three hero showcase frames.
const PREFERRED_SHOWCASE = [
    "leeann-on-cybersecurity",
    "showcase-project-trace",
    "boise-company-trip"
];

/**
 * "five" for 5, "12" for 12.
 * @param {number} count
 */
const countWord = (count) => NUMBER_WORDS[count] ?? String(count);

/**
 * Picks up to three clean, whole showcase reels for the hero, avoiding a
 * duplicate of the newest video that opens the catalog right underneath.
 * @param {import("./layout.js").Video[]} videos newest first
 */
const showcaseReels = (videos) => {
    const byId = new Map(videos.map((video) => [video.id, video]));
    const picked = [];
    const seen = new Set();

    for (const id of PREFERRED_SHOWCASE) {
        const video = byId.get(id);

        if (video && !seen.has(video.id)) {
            picked.push(video);
            seen.add(video.id);
        }
    }

    if (picked.length < 3) {
        const ordered = cardOrder(videos);
        const candidates = ordered.filter((video) => video.id !== videos[0]?.id);

        for (const video of [...candidates, ...ordered]) {
            if (picked.length === 3) {
                break;
            }

            if (!seen.has(video.id)) {
                picked.push(video);
                seen.add(video.id);
            }
        }
    }

    return picked;
};

/**
 * When a series was posted, its year said once.
 * @param {string} first ISO date
 * @param {string} last ISO date
 */
const dateSpan = (first, last) => {
    const [from, to] = [first, last].map((date) => new Date(`${date}T00:00:00Z`));
    const year = from.getUTCFullYear();

    if (year !== to.getUTCFullYear()) {
        return html`${dateTime(first)} to&nbsp;${dateTime(last)}`;
    }

    if (from.getUTCMonth() === to.getUTCMonth()) {
        return html`<time datetime="${first}">${MONTH_DAY.format(from)}</time>&nbsp;to&nbsp;<time datetime="${last}">${to.getUTCDate()}, ${year}</time>`;
    }

    return html`<time datetime="${first}">${MONTH_DAY.format(from)}</time> to&nbsp;<time datetime="${last}">${MONTH_DAY.format(to)}, ${year}</time>`;
};

/**
 * The featured series on soft ice-blue ground, with five spaced numbered cards.
 * @param {import("./layout.js").Site} site
 * @param {{ slug: string, name: string }} series
 * @param {string} root
 */
const seriesSection = (site, series, root) => {
    const parts = seriesParts({ series: series.slug }, site.videos);
    const first = parts[0];
    const last = parts.at(-1);
    const total = runningTime(parts);
    const intro = SERIES_INTROS[series.slug];
    const count = intro ? `${intro}, in ${countWord(parts.length)} part${parts.length === 1 ? "" : "s"}` : plural(parts.length, "part");
    const span = first.datePosted !== last.datePosted
        ? html`posted ${oneADay(parts) ? "one a day " : ""}from ${dateSpan(first.datePosted, last.datePosted)}`
        : html`posted ${dateTime(first.datePosted)}`;

    return html`<section class="quest" id="${series.slug}" aria-labelledby="quest-title">
	<div class="container">
		<div class="quest__head">
			<div class="quest__intro">
				<h2 class="section-title" id="quest-title">${series.name}</h2>
				<p class="quest__lede">${count}, ${span}.${total !== null && ` Watch in order: ${spokenLength(clock(total))} in all.`}</p>
			</div>
			<p class="quest__actions"><a class="button" href="${root}videos/${first.id}/">${PLAY_ICON} Start with Part ${first.part}</a> ${copyButton(`${root}tags/${series.slug}/`, series.name, "button button--light", "Copy series link")} <a class="quest__page" href="${root}tags/${series.slug}/">${series.name} on its own page</a></p>
		</div>
		<div class="quest__track" aria-hidden="true" data-quest-track><span class="quest__progress"></span></div>
		<ol class="quest__boards" data-quest-boards>
			${parts.map((video) => html`<li class="board">
				<a class="board__link" href="${root}videos/${video.id}/" data-reel-link>
					<span class="board__bar"><span class="board__part">Part ${String(video.part).padStart(2, "0")}</span>${video.length && html`<span class="board__len">${video.length}</span>`}</span>
					<span class="board__image" data-reel>${picture(site, video, root, { sizes: SIZES.board })}</span>
					<span class="board__body"><span class="board__title">${smartQuotes(partTitle(video.title, series.name))}</span></span>
				</a>
				<div class="board__foot">
					<span class="board__meta">${dateTime(video.datePosted, "medium")}</span>
					${copyButton(`${root}videos/${video.id}/`, `${series.name}, Part ${video.part}`, "board__copy", "Copy link", true)}
				</div>
			</li>`)}
		</ol>
	</div>
</section>`;
};

/**
 * @param {import("./layout.js").Site} site
 * @returns {string}
 */
export const homePage = (site) => {
    const root = "./";
    const videos = newestFirst(site.videos);
    const topics = popularTags(site.tags, site.tags.length);
    const series = featuredSeries(site);
    const featured = showcaseReels(videos);

    const body = html`<section class="hero" aria-labelledby="page-title">
	<div class="container hero__inner">
		<div class="hero__copy">
			<h1 class="hero__title" id="page-title"><span class="hero__line"><span class="hero__line-inner">See what students</span></span> <span class="hero__line"><span class="hero__line-inner">build at BYU-Idaho</span></span></h1>
			<p class="hero__lede">Short reels on student projects, internships, and advice from our faculty.</p>
			<form class="search hero__search" role="search" action="./" method="get" data-search-form data-needs-js hidden>
				<label class="visually-hidden" for="search">Search videos</label>
				<div class="search__field">${SEARCH_ICON}<input class="search__input" id="search" name="q" type="search" autocomplete="off" enterkeyhint="search" spellcheck="false" placeholder="Try portfolio, interviews, internships..." data-placeholder-short="Search videos..." data-search-input><button class="search__submit" type="submit">Search</button></div>
			</form>
			<div class="hero__meta">
				<span class="hero__count" data-results>${libraryLine(videos)}</span>
				<span class="hero__links">
					<a class="hero__open" href="${root}wall/">Open video wall ${ARROW}</a>
					<a class="hero__open" href="${DEPARTMENT_URL}">Our degrees ${ARROW}</a>
				</span>
			</div>
		</div>
		${featured.length > 0 && html`<ul class="showcase" aria-label="Featured videos" data-showcase>
			${featured.map((video, slot) => html`<li class="showcase__item" data-showcase-item="${slot}">
				<a class="showcase__link" href="${root}videos/${video.id}/" data-reel-link>
					<span class="showcase__frame" data-reel>${picture(site, video, root, { sizes: SIZES.showcase, loading: "eager", priority: slot === 0 })}</span>
					${video.length && html`<span class="showcase__time" aria-hidden="true">${video.length}</span>`}
					<span class="showcase__caption">${smartQuotes(video.title)}</span>
				</a>
			</li>`)}
		</ul>`}
	</div>
</section>

<section class="index" id="all-videos" aria-labelledby="listing-heading">
	<div class="container">
		<div class="section-head">
			<div class="section-head__intro">
				<h2 class="section-title" id="listing-heading" tabindex="-1">All videos</h2>
				<p class="section-head__lede">Every video has its own page and a link you can send to a student.</p>
			</div>
			<div class="section-head__tools" data-needs-js hidden>
				${sortControl("newest")}
				${copyLink("Copy link to this list")}
			</div>
		</div>
		${topics.length > 0 && html`<nav class="topic-bar" id="topics" aria-label="Filter by topic" data-topic-bar>
			<a class="topic-chip" href="./" data-topic-chip="" aria-current="true">All <span class="topic-chip__count">${videos.length}</span></a>
			${topics.map((tag) => html`<a class="topic-chip" href="${root}tags/${tag.slug}/" data-topic-chip="${tag.slug}" data-topic-name="${tag.name}">${tag.name} <span class="topic-chip__count">${tag.count}</span></a>`)}
			<a class="topic-chip topic-chip--all-link" href="${root}tags/">All ${plural(topics.length, "topic")} ${ARROW}</a>
		</nav>`}
		<p class="visually-hidden" data-announce role="status"></p>
		<ol class="grid" data-video-list data-tile-sizes="${SIZES.tile}" data-phone-fold="${PHONE_FOLD}">
			${videos.map((video, index) => tile(site, video, root, index))}
		</ol>
		${videos.length > PHONE_FOLD && html`<p class="index__more" data-show-all-row hidden><button class="button button--light" type="button" data-show-all>Show all ${plural(videos.length, "video")}</button></p>`}
		<div class="empty" data-empty hidden>
			<p class="empty__line">No videos match that search.</p>
			<p>Try a broader word, like <a href="./?q=resume">resume</a> or <a href="./?q=interview">interview</a>, or pick another topic above.</p>
			<p><button class="button" type="button" data-clear-search>Clear filters</button></p>
		</div>
	</div>
</section>

${series && seriesSection(site, series, root)}`;

    return layout({
        site,
        root,
        path: "",
        title: SITE_NAME,
        description: "Videos from the BYU-Idaho Department of Computer Science and Engineering. Search them, browse them by topic, and share a link to any one.",
        body,
        current: "videos",
        home: true,
        structuredData: site.siteUrl ? [websiteSchema(site.siteUrl)] : []
    });
};
