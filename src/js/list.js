/**
 * Search, inline topic filtering, and sort for a grid of videos. Everything
 * lives in the address (?q=, ?topic=, ?sort=), so any filtered view can be
 * shared as a link, and the grid FLIP-animates smoothly around what stays.
 */
import { matches } from "./search.js";
import { countText, isPlainClick, listUrl, orderText, readListParams } from "./state.js";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Runs `change`, then smoothly slides every surviving card from its old box
 * to its new box and staggers newly revealed cards upward into place.
 * Under reduced motion, runs `change` immediately.
 * @param {HTMLElement[]} cards
 * @param {() => void} change
 */
const closeUp = (cards, change) => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || typeof Element.prototype.animate !== "function") {
        change();
        return;
    }

    const before = new Map(cards.filter((card) => !card.hidden).map((card) => [card, card.getBoundingClientRect()]));

    for (const card of cards) {
        for (const animation of card.getAnimations()) {
            animation.cancel();
        }
    }

    change();

    let entered = 0;

    for (const card of cards) {
        if (card.hidden) {
            continue;
        }

        const was = before.get(card);
        const now = card.getBoundingClientRect();

        if (!was || Math.abs(was.width - now.width) > 1) {
            const delay = Math.min(entered * 22, 220);
            entered += 1;
            card.animate(
                [
                    { opacity: 0, transform: "translateY(14px) scale(0.97)" },
                    { opacity: 1, transform: "none" }
                ],
                { duration: 280, delay, easing: EASE, fill: "backwards" }
            );
        } else if (was.left !== now.left || was.top !== now.top) {
            card.animate(
                [
                    { transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)` },
                    { transform: "none" }
                ],
                { duration: 340, easing: EASE }
            );
        }
    }
};

export const initList = () => {
    const list = /** @type {HTMLElement | null} */ (document.querySelector("[data-video-list]"));

    if (!list) {
        return;
    }

    const cards = [...list.querySelectorAll(":scope > li")].map((card) => ({
        card: /** @type {HTMLElement} */ (card),
        id: card.getAttribute("data-id") ?? "",
        words: (card.getAttribute("data-search") ?? "").split(" "),
        tags: (card.getAttribute("data-tags") ?? "").split(",").filter(Boolean),
        order: Number(card.getAttribute("data-order"))
    }));
    const input = /** @type {HTMLInputElement | null} */ (document.querySelector("[data-search-input]"));
    const sort = /** @type {HTMLSelectElement | null} */ (document.querySelector("[data-sort]"));
    const topicChips = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll("[data-topic-chip]")]);
    const topicNames = new Map(
        topicChips
            .filter((chip) => chip.dataset.topicChip)
            .map((chip) => [chip.dataset.topicChip ?? "", chip.dataset.topicName ?? chip.textContent?.trim() ?? ""])
    );
    const results = document.querySelector("[data-results]");
    const empty = document.querySelector("[data-empty]");
    const heading = document.getElementById("listing-heading");
    const headingText = heading?.textContent ?? "";
    const restText = results?.textContent ?? undefined;
    const baseTitle = document.title;
    const defaultOrder = list.dataset.defaultOrder === "oldest" ? "oldest" : "newest";
    const { leadSizes, tileSizes } = list.dataset;
    let shownOrder = defaultOrder;
    const foldAt = Number(list.dataset.phoneFold) || 0;
    let foldIndex = foldAt;
    const showAllRow = document.querySelector("[data-show-all-row]");
    const showAll = document.querySelector("[data-show-all]");
    let unfolded = false;

    const params = readListParams(window.location.search, defaultOrder);
    let activeTopic = topicNames.has(params.topic) ? params.topic : "";

    if (input) {
        input.value = params.query;
    }

    if (sort) {
        sort.value = params.order;
    }

    const syncChips = () => {
        for (const chip of topicChips) {
            const slug = chip.dataset.topicChip ?? "";
            if (slug === activeTopic) {
                chip.setAttribute("aria-current", "true");
            } else {
                chip.removeAttribute("aria-current");
            }
        }
    };

    const announcer = document.querySelector("[data-announce]");
    let announceTimer;

    const announce = (text, when, spoken = text) => {
        clearTimeout(announceTimer);

        if (results) {
            results.textContent = text;
        }

        if (!announcer || when === "never") {
            return;
        }

        if (when === "now") {
            announcer.textContent = spoken;
        } else {
            announceTimer = setTimeout(() => {
                announcer.textContent = spoken;
            }, 700);
        }
    };

    /**
     * @param {boolean} plain no search, no topic filter, and the list's own order
     */
    const markLead = (plain) => {
        if (!leadSizes || !tileSizes) {
            return;
        }

        const lead = plain ? list.querySelector(":scope > li:not([hidden])") : null;

        for (const { card } of cards) {
            const on = card === lead;
            card.classList.toggle("tile--lead", on);

            for (const source of card.querySelectorAll("source")) {
                const sizes = on ? leadSizes : tileSizes;

                if (source.getAttribute("sizes") !== sizes) {
                    source.setAttribute("sizes", sizes);
                }
            }
        }
    };

    /**
     * @param {{ announce?: "now" | "after-pause" | "never", animate?: boolean, reordered?: boolean }} [options]
     */
    const update = ({ announce: when = "now", animate = false, reordered = false } = {}) => {
        const query = input ? input.value.trim() : "";
        const order = sort ? (sort.value === "oldest" ? "oldest" : "newest") : defaultOrder;
        const topicName = activeTopic ? (topicNames.get(activeTopic) ?? "") : "";
        const filtered = query !== "" || activeTopic !== "";
        const folded = foldAt > 0 && !unfolded && !filtered;
        foldIndex = foldAt;
        let shown = 0;
        let poolTotal = 0;

        syncChips();

        const change = () => {
            if (order !== shownOrder) {
                const sorted = [...cards].sort((a, b) => (order === "oldest" ? b.order - a.order : a.order - b.order));
                list.append(...sorted.map(({ card }) => card));
                shownOrder = order;
            }

            shown = 0;
            poolTotal = 0;

            for (const { card, words, tags } of cards) {
                const inTopic = activeTopic === "" || tags.includes(activeTopic);
                poolTotal += inTopic ? 1 : 0;
                const show = inTopic && matches(words, query);
                card.hidden = !show;
                if (show && (animate || filtered || unfolded || order !== defaultOrder)) {
                    card.classList.remove("is-scroll-waiting");
                }
                shown += show ? 1 : 0;
            }

            [...list.children].forEach((card, index) => {
                card.classList.toggle("tile--folded", folded && index >= foldIndex);
            });

            if (showAllRow) {
                showAllRow.hidden = !folded;
            }

            markLead(!filtered && order === defaultOrder);
        };

        if (animate) {
            closeUp(cards.map(({ card }) => card), change);
        } else {
            change();
        }

        const count = countText(shown, activeTopic ? poolTotal : cards.length, query, restText, topicName);
        announce(count, when, reordered ? orderText(order, count) : count);

        if (empty) {
            empty.hidden = shown > 0 || !filtered;
        }

        if (input && heading) {
            heading.textContent = query !== "" ? "Search results" : topicName || headingText;
        } else if (heading?.dataset.headingNewest && heading.dataset.headingOldest) {
            heading.textContent = order === "oldest" ? heading.dataset.headingOldest : heading.dataset.headingNewest;
        }

        document.title = query !== ""
            ? `“${query}” | ${baseTitle}`
            : topicName
                ? `${topicName} | ${baseTitle}`
                : baseTitle;

        const url = listUrl(window.location.href, query, order, defaultOrder, activeTopic);

        if (url !== window.location.href) {
            window.history.replaceState(window.history.state, "", url);
        }
    };

    const showResults = () => {
        if (!heading) {
            return;
        }

        heading.focus({ preventScroll: true });

        const first = [...list.children].find((card) => !card.hidden && card.getClientRects().length > 0)
            ?? (empty && !empty.hidden ? empty : null);
        const box = first?.getBoundingClientRect();

        if (box && box.top >= 0 && box.bottom <= window.innerHeight) {
            return;
        }

        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        heading.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    };

    input?.addEventListener("input", () => update({ announce: "after-pause", animate: true }));
    sort?.addEventListener("change", () => update({ animate: true, reordered: true }));

    for (const chip of topicChips) {
        chip.addEventListener("click", (event) => {
            if (!isPlainClick(event)) {
                return;
            }

            event.preventDefault();
            const slug = chip.dataset.topicChip ?? "";
            activeTopic = slug !== "" && slug === activeTopic ? "" : slug;
            update({ announce: "now", animate: true });
        });
    }

    input?.form?.addEventListener("submit", (event) => {
        event.preventDefault();
        update();
        showResults();
    });

    showAll?.addEventListener("click", () => {
        unfolded = true;
        update({ announce: "never", animate: true });
        list.children[foldIndex]?.querySelector("a")?.focus();
    });

    const shortHint = input?.dataset.placeholderShort;

    if (input && shortHint && window.matchMedia) {
        const fullHint = input.placeholder;
        const phone = window.matchMedia("(max-width: 699px), (min-width: 800px) and (max-width: 1023px)");
        const hint = () => {
            input.placeholder = phone.matches ? shortHint : fullHint;
        };

        hint();
        phone.addEventListener("change", hint);
    }

    for (const control of document.querySelectorAll("[data-clear-search]")) {
        control.addEventListener("click", (event) => {
            if (!input) {
                return;
            }

            event.preventDefault();
            input.value = "";
            activeTopic = "";
            update({ announce: "now", animate: true });
            input.focus();
        });
    }

    if (input) {
        for (const button of document.querySelectorAll("[data-search-button]")) {
            button.addEventListener("click", (event) => {
                event.preventDefault();
                input.focus();
            });
        }

        if (window.location.hash === "#search") {
            input.focus();
            window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
        }
    }

    update({ announce: params.query === "" && activeTopic === "" ? "never" : "after-pause" });

    return {
        /**
         * Filters the catalog to a topic slug (or clears it with "") and scrolls
         * the listing heading into view when needed.
         * @param {string} slug
         */
        selectTopic: (slug) => {
            activeTopic = topicNames.has(slug) ? slug : "";
            update({ announce: "now", animate: true });
            showResults();
        }
    };
};
