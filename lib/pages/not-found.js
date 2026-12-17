/**
 * The page for addresses that go nowhere: what happened, a search that goes
 * to the home page's results, a way to every video, and the topics so a
 * mistyped link still lands somewhere useful.
 */
import { html } from "../html.js";
import { plural, popularTags } from "../site.js";
import { SEARCH_ICON, layout } from "./layout.js";

export const MISSING_TOPICS = 8;

/**
 * GitHub Pages serves this for any missing address, at any depth, so its
 * links start from the site's root path instead of being relative. (A <base>
 * would also send the skip link's #main to the home page.)
 * @param {import("./layout.js").Site} site
 * @returns {string}
 */
export const notFoundPage = (site) => {
    const root = site.siteUrl ? new URL(site.siteUrl).pathname : "/";
    const topics = popularTags(site.tags, site.tags.length);
    const shown = topics.slice(0, MISSING_TOPICS);

    return layout({
        site,
        root,
        path: "404.html",
        noindex: true,
        title: "Page not found",
        description: "This address doesn’t go to a video.",
        body: html`<section class="missing" aria-labelledby="page-title">
	<div class="container missing__inner">
		<div>
			<h1 class="missing__title" id="page-title">Page not found</h1>
			<p class="missing__lede">This address doesn’t go to a video. Search the library, or pick a topic below.</p>
		</div>
		<div class="missing__find">
			<form class="search" role="search" action="${root}" method="get" data-needs-js hidden>
				<label class="visually-hidden" for="missing-search">Search videos</label>
				<div class="search__field">${SEARCH_ICON}<input class="search__input" id="missing-search" name="q" type="search" autocomplete="off" enterkeyhint="search" spellcheck="false" placeholder="Try portfolio or interviews"><button class="search__submit" type="submit">Search</button></div>
			</form>
			<p class="missing__actions"><a class="button button--light" href="${root}">See all videos</a> <a class="button button--outline" href="${root}contact/">Be in a video</a></p>
		</div>
	</div>
</section>
${shown.length > 0 && html`
<section class="index index--missing" aria-labelledby="topics-title">
	<div class="container">
		<div class="section-head">
			<div class="section-head__intro">
				<h2 class="section-title" id="topics-title">Browse by topic</h2>
				<p class="section-head__lede">${shown.length < topics.length
                    ? html`The ${shown.length} most used of ${plural(topics.length, "topic")}.`
                    : html`All ${plural(topics.length, "topic")}, the most used first.`}</p>
			</div>
		</div>
		<nav class="topic-bar" aria-label="Topics">
			${shown.map((tag) => html`<a class="topic-chip" href="${root}?topic=${tag.slug}">${tag.name} <span class="topic-chip__count">${tag.count}</span></a>`)}
		</nav>
	</div>
</section>`}`
    });
};
