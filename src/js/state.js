/**
 * The parts of the list and player that don't touch the page: reading and
 * writing the address, and the wording of the results count. Shared by the
 * build and the browser, and covered by tests.
 */

const ORDERS = ["newest", "oldest"];
const SOURCES = ["youtube", "instagram"];

/**
 * "1 video", "2 videos".
 * @param {number} count
 * @param {string} word
 */
export const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * The search, topic filter, and sort order in an address's query string.
 * Anything that isn't a known order falls back to the page's default.
 * @param {string} search like "?q=portfolio&topic=projects&sort=oldest"
 * @param {"newest" | "oldest"} [defaultOrder]
 * @returns {{ query: string, order: "newest" | "oldest", topic: string }}
 */
export const readListParams = (search, defaultOrder = "newest") => {
    const params = new URLSearchParams(search);
    const order = params.get("sort");

    return {
        query: (params.get("q") ?? "").trim(),
        order: ORDERS.includes(order ?? "") ? /** @type {"newest" | "oldest"} */ (order) : defaultOrder,
        topic: (params.get("topic") ?? "").trim().toLowerCase()
    };
};

/**
 * The address for a search, topic filter, and order. Defaults are left out,
 * so the plain list keeps a plain address.
 * @param {string} href
 * @param {string} query
 * @param {"newest" | "oldest"} order
 * @param {"newest" | "oldest"} [defaultOrder]
 * @param {string} [topic]
 */
export const listUrl = (href, query, order, defaultOrder = "newest", topic = "") => {
    const url = new URL(href);

    if (query === "") {
        url.searchParams.delete("q");
    } else {
        url.searchParams.set("q", query);
    }

    if (topic === "") {
        url.searchParams.delete("topic");
    } else {
        url.searchParams.set("topic", topic);
    }

    if (order === defaultOrder) {
        url.searchParams.delete("sort");
    } else {
        url.searchParams.set("sort", order);
    }

    return url.href;
};

/**
 * The results count: "36 videos" (or the page's own words for the whole
 * list), "5 videos in Getting an internship", "5 of 36 videos match “port”",
 * or "No videos match “x”".
 * @param {number} shown
 * @param {number} total
 * @param {string} query
 * @param {string} [rest] what to say with no search or topic filter
 * @param {string} [topicName]
 */
export const countText = (shown, total, query, rest, topicName = "") => {
    if (query === "" && !topicName) {
        return rest || plural(total, "video");
    }

    if (query === "" && topicName) {
        return `${plural(shown, "video")} in ${topicName}`;
    }

    if (topicName) {
        return shown === 0
            ? `No videos in ${topicName} match “${query}”`
            : `${shown} of ${plural(total, "video")} in ${topicName} match “${query}”`;
    }

    return shown === 0 ? `No videos match “${query}”` : `${shown} of ${plural(total, "video")} match “${query}”`;
};

/**
 * What a screen reader hears when the order changes: the order first, then
 * the count, so a count that stayed the same still says what happened.
 * @param {"newest" | "oldest"} order
 * @param {string} count
 */
export const orderText = (order, count) => `${order === "oldest" ? "Oldest" : "Newest"} first, ${count}`;

/**
 * True for "youtube" or "instagram".
 * @param {unknown} value
 * @returns {value is "youtube" | "instagram"}
 */
export const isSource = (value) => typeof value === "string" && SOURCES.includes(value);

/**
 * The player a video page opens on.
 * @param {{ requested: string | null, preferred: string | null, available: string[], fallback: string }} options
 * @returns {string | null}
 */
export const chooseSource = ({ requested, preferred, available, fallback }) => {
    const usable = available.filter(isSource);
    return [requested, preferred, fallback].find((source) => isSource(source) && usable.includes(source)) ?? usable[0] ?? null;
};

/**
 * The one player a video has when the viewer prefers the other.
 * @param {{ preferred: string | null, available: string[] }} options
 * @returns {string | null}
 */
export const onlySource = ({ preferred, available }) => {
    const usable = available.filter(isSource);
    return usable.length === 1 && isSource(preferred) && usable[0] !== preferred ? usable[0] : null;
};

/**
 * The player a link asks for with ?source=, if this video has it.
 * @param {string} search
 * @param {string[]} available
 * @returns {string | null}
 */
export const requestedSource = (search, available) => {
    const source = new URLSearchParams(search).get("source") ?? "";
    return SOURCES.includes(source) && available.includes(source) ? source : null;
};

/**
 * The address with the chosen player. The default player is left out.
 * @param {string} href
 * @param {string} source
 * @param {string} defaultSource
 */
export const playerUrl = (href, source, defaultSource) => {
    const url = new URL(href);

    if (source === defaultSource) {
        url.searchParams.delete("source");
    } else {
        url.searchParams.set("source", source);
    }

    return url.href;
};

/**
 * The visible state of a player after its current frame has been shown.
 * @param {{ source: string, elapsedMs: number, sawInstagramMessage: boolean }} options
 * @returns {"loading" | "ready" | "slow"}
 */
export const playerState = ({ source, elapsedMs, sawInstagramMessage }) => {
    if (source === "youtube" || sawInstagramMessage) {
        return "ready";
    }

    return source === "instagram" && elapsedMs >= 10000 ? "slow" : "loading";
};

/**
 * Phones with a share sheet use it; other devices copy the link.
 * @param {{ canShare: boolean, coarsePointer: boolean }} options
 * @returns {"share" | "copy"}
 */
export const shareMode = ({ canShare, coarsePointer }) => canShare && coarsePointer ? "share" : "copy";

/**
 * True for a plain click with the main button.
 * @param {{ button: number, metaKey: boolean, ctrlKey: boolean, shiftKey: boolean, altKey: boolean, defaultPrevented: boolean }} click
 */
export const isPlainClick = (click) => click.button === 0
    && !click.metaKey && !click.ctrlKey && !click.shiftKey && !click.altKey
    && !click.defaultPrevented;

/**
 * The video id in ?v=, or an empty string.
 * @param {string} search
 * @returns {string}
 */
export const readVideoParam = (search) => (new URLSearchParams(search).get("v") ?? "").trim();

/**
 * The address with or without ?v=<id>, leaving search, topic, and order alone.
 * @param {string} href
 * @param {string | null} id
 */
export const videoModalUrl = (href, id) => {
    const url = new URL(href);

    if (id) {
        url.searchParams.set("v", id);
    } else {
        url.searchParams.delete("v");
    }

    return url.href;
};

/**
 * The canonical shareable video page URL for a video opened in the modal.
 * Includes ?source= only when the video has both players and the non-default
 * player is selected.
 * @param {string} pageHref current home page address
 * @param {string} id video id
 * @param {string} [source] active player source
 * @param {string} [defaultSource] default player source
 */
export const videoShareUrl = (pageHref, id, source = "", defaultSource = "") => {
    const base = new URL(pageHref);
    base.search = "";
    base.hash = "";
    const url = new URL(`videos/${id}/`, base);

    if (source && defaultSource && source !== defaultSource) {
        url.searchParams.set("source", source);
    }

    return url.href;
};

/**
 * A list page that led to this video, if it belongs to this site: the home
 * page, with or without a search or topic filter.
 * @param {string} referrer
 * @param {string} here
 * @returns {{ href: string, kind: "results" | "home" } | null}
 */
export const backTarget = (referrer, here) => {
    if (!referrer) {
        return null;
    }

    try {
        const current = new URL(here);
        const previous = new URL(referrer);
        const videoPath = current.pathname.match(/^(.*\/)videos\/[^/]+\/$/);

        if (!videoPath || previous.origin !== current.origin) {
            return null;
        }

        const root = videoPath[1];

        if (previous.pathname !== root) {
            return null;
        }

        const params = readListParams(previous.search);
        const filtered = params.query !== "" || params.topic !== "";
        return { href: referrer, kind: filtered ? "results" : "home" };
    } catch {
        return null;
    }
};

/**
 * The height in an Instagram player's MEASURE message, or null.
 * @param {unknown} data
 * @returns {number | null}
 */
export const measuredHeight = (data) => {
    let message = data;

    if (typeof message === "string") {
        try {
            message = JSON.parse(message);
        } catch {
            return null;
        }
    }

    const height = Number(message?.details?.height);
    return message?.type === "MEASURE" && Number.isFinite(height) && height > 100 && height < 5000 ? Math.ceil(height) : null;
};
