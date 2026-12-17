/**
 * In-page video player modal on the home page. Clicking any video reel or card
 * opens the embedded player right over the catalog (keeping the viewer's filter
 * and scroll position), while Copy link always copies the video's shareable
 * /videos/<id>/ address so pasted links show a thumbnail and title preview.
 */
import { readPreference, savePreference } from "./preference.js";
import { copyText } from "./share.js";
import {
    chooseSource,
    isPlainClick,
    measuredHeight,
    onlySource,
    playerState,
    readVideoParam,
    shareMode,
    videoModalUrl,
    videoShareUrl
} from "./state.js";

const NAMES = { youtube: "YouTube", instagram: "Instagram" };
const INSTAGRAM_ORIGIN = "https://www.instagram.com";
const YOUTUBE_ID = /^[\w-]{11}$/;
const INSTAGRAM_PATH = /^\/(?:[\w.]+\/)?(?:p|reel|reels)\/([\w-]+)\/?$/;
const LINK_RE = /\[([^[\]\n]+)\]\((https:\/\/[^\s<>"]+)\)|(https?:\/\/[^\s<>"'“”‘’[\]]+)/g;
const LONG_DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

/**
 * @param {string} value
 * @returns {string | null}
 */
const parseYoutubeId = (value) => {
    try {
        const url = new URL(value);
        if (url.protocol !== "https:") {
            return null;
        }
        const host = url.hostname.replace(/^(?:www|m)\./, "");
        let id = null;
        if (host === "youtu.be") {
            id = url.pathname.slice(1);
        } else if (host === "youtube.com") {
            id = url.pathname === "/watch"
                ? url.searchParams.get("v")
                : url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)\/?$/)?.[1] ?? null;
        }
        return id && YOUTUBE_ID.test(id) ? id : null;
    } catch {
        return null;
    }
};

/**
 * @param {string} value
 * @returns {string | null}
 */
const parseInstagramCode = (value) => {
    try {
        const url = new URL(value);
        if (url.protocol !== "https:" || url.hostname.replace(/^www\./, "") !== "instagram.com") {
            return null;
        }
        return url.pathname.match(INSTAGRAM_PATH)?.[1] ?? null;
    } catch {
        return null;
    }
};

/**
 * @param {string} link
 * @returns {"tall" | "wide"}
 */
const youtubeShape = (link) => {
    try {
        return new URL(link).pathname.startsWith("/shorts/") ? "tall" : "wide";
    } catch {
        return "wide";
    }
};

/**
 * @param {{ youtube?: string, instagram?: string }} video
 * @returns {{ youtube?: string, instagram?: string }}
 */
const embedUrlsFor = (video) => {
    const urls = {};
    const yt = video.youtube ? parseYoutubeId(video.youtube) : null;
    const ig = video.instagram ? parseInstagramCode(video.instagram) : null;

    if (yt) {
        urls.youtube = `https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1`;
    }

    if (ig) {
        urls.instagram = `https://www.instagram.com/p/${ig}/embed/`;
    }

    return urls;
};

/**
 * @param {string} slug
 * @param {Record<string, string>} names
 */
const tagName = (slug, names) => {
    if (Object.hasOwn(names, slug)) {
        return names[slug];
    }

    const spaced = slug.replaceAll("-", " ");
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/**
 * @param {string} a
 * @param {string} b
 */
const sameText = (a, b) => {
    const clean = (value) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    return clean(a) === clean(b);
};

/**
 * @param {{ title: string, description?: string, series?: string, part?: number }} video
 */
const usableCaption = (video) => {
    const caption = video.description?.trim() ?? "";
    const seriesLabel = video.series && video.part ? `${video.series} Part ${video.part}` : "";

    return caption !== "" && !sameText(caption, video.title)
        && !(seriesLabel && sameText(caption, seriesLabel))
        && !/^[\p{L}\p{N} &'’–—-]+\s*[-–—,:]\s*Part\s+\d+\s*:?[\s]*$/iu.test(caption);
};

/**
 * @param {string} title
 * @param {string} seriesName
 */
const stripSeriesPrefix = (title, seriesName) => {
    if (!seriesName) {
        return title;
    }

    const prefix = new RegExp(`^${seriesName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")},?\\s+Part\\s+\\d+\\s*:\\s*`, "i");
    return title.replace(prefix, "") || title;
};

/**
 * @param {string} isoDate
 */
const formatLongDate = (isoDate) => LONG_DATE.format(new Date(`${isoDate}T00:00:00Z`));

/**
 * Safely appends text with markdown [label](https://...) and bare http(s) URLs
 * rendered as <a> elements. Never touches innerHTML.
 * @param {Node} container
 * @param {string} text
 */
const appendLinkified = (container, text) => {
    let last = 0;
    const pattern = new RegExp(LINK_RE);
    let match;

    while ((match = pattern.exec(text)) !== null) {
        if (match.index > last) {
            container.append(document.createTextNode(text.slice(last, match.index)));
        }

        const label = match[1] ?? match[3].replace(/[.,;:!?')]+$/, "");
        const rawUrl = match[2] ?? label;
        let validUrl = null;

        try {
            const parsed = new URL(rawUrl);
            if (parsed.protocol === "https:" || parsed.protocol === "http:") {
                validUrl = parsed.href;
            }
        } catch {
            validUrl = null;
        }

        if (validUrl) {
            const link = document.createElement("a");
            link.href = validUrl;
            link.textContent = label;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            container.append(link);

            // Preserve any punctuation trimmed from a bare URL.
            if (!match[1] && rawUrl.length < match[3].length) {
                container.append(document.createTextNode(match[3].slice(rawUrl.length)));
            }
        } else {
            container.append(document.createTextNode(match[0]));
        }

        last = pattern.lastIndex;
    }

    if (last < text.length) {
        container.append(document.createTextNode(text.slice(last)));
    }
};

/**
 * Finds the best already-cached poster src for a video from the home page, or
 * falls back to its cover file or YouTube thumbnail.
 * @param {{ id: string, youtube?: string }} video
 */
const posterSrcFor = (video) => {
    const existing = /** @type {HTMLImageElement | null} */ (document.querySelector(`[data-id="${CSS.escape(video.id)}"] img`));
    if (existing?.currentSrc) {
        return existing.currentSrc;
    }

    if (existing?.getAttribute("src")) {
        return existing.getAttribute("src");
    }

    const yt = video.youtube ? parseYoutubeId(video.youtube) : null;
    if (yt) {
        return youtubeShape(video.youtube) === "tall"
            ? `https://i.ytimg.com/vi/${yt}/oar2.jpg`
            : `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
    }

    return `./covers/${video.id}.jpg`;
};

/**
 * Creates an SVG close icon cleanly without innerHTML.
 */
const closeIcon = () => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M6 6 18 18M18 6 6 18");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.4");
    path.setAttribute("stroke-linecap", "round");
    svg.append(path);
    return svg;
};

/**
 * @param {{ selectTopic: (slug: string) => void } | null} listHook
 * @returns {{ prefer: (source: string) => void } | null}
 */
export const initModal = (listHook = null) => {
    if (!document.querySelector("[data-video-list]")) {
        return null;
    }

    /** @type {Promise<{ videos: any[], byId: Map<string, any>, names: Record<string, string> }> | null} */
    let catalogPromise = null;

    const loadCatalog = () => {
        if (!catalogPromise) {
            catalogPromise = Promise.all([
                fetch("./data/videos.json").then((response) => {
                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }
                    return response.json();
                }),
                fetch("./data/tags.json").then((response) => (response.ok ? response.json() : {}))
            ]).then(([videos, names]) => ({
                videos,
                byId: new Map(videos.map((video) => [video.id, video])),
                names: names ?? {}
            })).catch((error) => {
                catalogPromise = null;
                throw error;
            });
        }

        return catalogPromise;
    };

    /** @type {HTMLDialogElement | null} */
    let dialog = null;
    /** @type {HTMLElement | null} */
    let surface = null;
    /** @type {HTMLElement | null} */
    let mediaColumn = null;
    /** @type {HTMLElement | null} */
    let detailsColumn = null;
    /** @type {HTMLButtonElement | null} */
    let closeButton = null;
    /** @type {HTMLIFrameElement | null} */
    let activeIframe = null;
    /** @type {HTMLElement | null} */
    let activePlayerEl = null;
    /** @type {any} */
    let activeVideo = null;
    /** @type {string} */
    let activeSource = "";
    /** @type {string} */
    let activeDefaultSource = "";
    /** @type {string[]} */
    let activeAvailable = [];
    /** @type {Record<string, string>} */
    let activeUrls = {};
    /** @type {HTMLElement | null} */
    let lastTrigger = null;
    let sawInstagramMessage = false;
    let shownAt = 0;
    let slowTimer;
    let copyTimer;
    /** @type {HTMLParagraphElement | null} */
    let statusLine = null;
    /** @type {HTMLParagraphElement | null} */
    let noteLine = null;
    /** @type {HTMLParagraphElement | null} */
    let onlyLine = null;
    /** @type {HTMLElement | null} */
    let playerBar = null;
    /** @type {HTMLButtonElement[]} */
    let sourceButtons = [];

    const mode = shareMode({
        canShare: typeof navigator.share === "function",
        coarsePointer: window.matchMedia?.("(pointer: coarse)")?.matches ?? false
    });

    const clearPlayerState = () => {
        clearTimeout(slowTimer);
        clearTimeout(copyTimer);
        activeIframe?.remove();
        activeIframe = null;
        activePlayerEl = null;
        activeVideo = null;
        activeSource = "";
        activeDefaultSource = "";
        activeAvailable = [];
        activeUrls = {};
        statusLine = null;
        noteLine = null;
        onlyLine = null;
        playerBar = null;
        sourceButtons = [];
    };

    let isModalOpen = false;

    const cleanupAfterClose = ({ syncUrl = true } = {}) => {
        if (!isModalOpen) {
            return;
        }

        isModalOpen = false;
        const trigger = lastTrigger;
        lastTrigger = null;
        clearPlayerState();
        document.documentElement.classList.remove("has-open-modal");

        if (syncUrl && readVideoParam(window.location.search)) {
            const nextUrl = videoModalUrl(window.location.href, null);
            window.history.replaceState(window.history.state, "", nextUrl);
        }

        if (dialog?.open) {
            dialog.close();
        }

        if (trigger && trigger.isConnected) {
            trigger.focus({ preventScroll: true });
        }
    };

    const closeModal = ({ syncUrl = true } = {}) => {
        if (!dialog?.open) {
            return;
        }

        cleanupAfterClose({ syncUrl });
    };

    const ensureDialog = () => {
        if (dialog) {
            return dialog;
        }

        dialog = document.createElement("dialog");
        dialog.className = "video-modal";
        dialog.setAttribute("data-video-modal", "");
        dialog.setAttribute("aria-labelledby", "video-modal-title");

        surface = document.createElement("div");
        surface.className = "video-modal__surface";

        const topBar = document.createElement("div");
        topBar.className = "video-modal__topbar";

        closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.className = "video-modal__close";
        closeButton.setAttribute("aria-label", "Close video");
        closeButton.setAttribute("data-modal-close", "");
        closeButton.append(closeIcon(), Object.assign(document.createElement("span"), {
            className: "video-modal__close-label",
            textContent: "Close"
        }));
        closeButton.addEventListener("click", () => closeModal());
        topBar.append(closeButton);

        const body = document.createElement("div");
        body.className = "video-modal__layout";

        mediaColumn = document.createElement("div");
        mediaColumn.className = "video-modal__media";

        detailsColumn = document.createElement("div");
        detailsColumn.className = "video-modal__details";

        body.append(mediaColumn, detailsColumn);
        surface.append(topBar, body);
        dialog.append(surface);
        document.body.append(dialog);

        dialog.addEventListener("click", (event) => {
            if (event.target === dialog) {
                closeModal();
            }
        });

        dialog.addEventListener("cancel", (event) => {
            event.preventDefault();
            closeModal();
        });

        dialog.addEventListener("close", () => {
            cleanupAfterClose({ syncUrl: true });
        });

        return dialog;
    };

    /** @param {string} source */
    const updatePlayerState = (source) => {
        if (!activePlayerEl) {
            return;
        }

        const state = playerState({ source, elapsedMs: performance.now() - shownAt, sawInstagramMessage });
        activePlayerEl.dataset.state = state;

        if (state === "slow" && !statusLine && playerBar && activeUrls.instagram) {
            statusLine = document.createElement("p");
            statusLine.className = "video-modal__status";
            statusLine.setAttribute("data-modal-player-status", "");
            statusLine.setAttribute("role", "status");
            statusLine.append("The Instagram player hasn't loaded. Instagram may be blocked on this network or by a browser extension. ");

            const link = document.createElement("a");
            const postUrl = new URL(activeUrls.instagram);
            postUrl.pathname = postUrl.pathname.replace(/embed\/?$/, "");
            link.href = postUrl.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "Watch on Instagram";
            statusLine.append(link);
            playerBar.append(statusLine);
        }

        if (statusLine) {
            statusLine.hidden = state !== "slow";
        }
    };

    /** @param {string | null} preferred */
    const updateOnlyNote = (preferred) => {
        const only = onlySource({ preferred, available: activeAvailable });

        if (only && !noteLine && playerBar) {
            noteLine = document.createElement("p");
            noteLine.className = "video-modal__only";
            noteLine.setAttribute("role", "status");
            playerBar.prepend(noteLine);
        }

        if (noteLine) {
            noteLine.textContent = only ? `Only on ${NAMES[only]}` : "";
            noteLine.hidden = !only;
        }

        if (onlyLine) {
            onlyLine.hidden = Boolean(only);
        }
    };

    /** @param {string} source */
    const switchSource = (source) => {
        const src = activeUrls[source];

        if (!src || !activePlayerEl || !activeIframe || !activeVideo) {
            return;
        }

        if (activePlayerEl.dataset.source !== source) {
            activePlayerEl.dataset.source = source;
            const fresh = /** @type {HTMLIFrameElement} */ (activeIframe.cloneNode(false));
            fresh.removeAttribute("style");
            fresh.title = `${activeVideo.title} (${NAMES[source]})`;
            fresh.src = src;
            activeIframe.replaceWith(fresh);
            activeIframe = fresh;
        }

        if (activeSource !== source) {
            clearTimeout(slowTimer);
            activeSource = source;
            sawInstagramMessage = false;
            shownAt = performance.now();
            updatePlayerState(source);

            if (source === "instagram") {
                slowTimer = setTimeout(() => updatePlayerState(source), 10000);
            }
        }

        for (const button of sourceButtons) {
            button.setAttribute("aria-pressed", String(button.dataset.modalSourceButton === source));
        }
    };

    window.addEventListener("message", (event) => {
        if (event.origin !== INSTAGRAM_ORIGIN || !activeIframe || event.source !== activeIframe.contentWindow || activeSource !== "instagram") {
            return;
        }

        let message = event.data;

        if (typeof message === "string") {
            try {
                message = JSON.parse(message);
            } catch {
                return;
            }
        }

        if (!message || (message.type !== "LOADING" && message.type !== "MEASURE")) {
            return;
        }

        sawInstagramMessage = true;
        clearTimeout(slowTimer);
        updatePlayerState("instagram");

        const height = measuredHeight(message);

        if (height !== null) {
            activeIframe.style.height = `${height}px`;
        }
    });

    /**
     * @param {any} video
     * @param {{ videos: any[], byId: Map<string, any>, names: Record<string, string> }} catalog
     * @param {{ historyMode?: "push" | "replace" | "none" }} [options]
     */
    const renderVideo = (video, catalog, { historyMode = "push" } = {}) => {
        const modal = ensureDialog();
        clearPlayerState();
        activeVideo = video;

        const urls = embedUrlsFor(video);
        const available = Object.keys(urls);
        const defaultSource = available[0] ?? "instagram";
        const preferred = readPreference();
        const chosen = chooseSource({
            requested: null,
            preferred,
            available,
            fallback: defaultSource
        }) ?? defaultSource;
        const shape = video.youtube ? youtubeShape(video.youtube) : "tall";

        activeUrls = urls;
        activeAvailable = available;
        activeDefaultSource = defaultSource;

        // Build media column (player bar + poster + iframe)
        const playerEl = document.createElement("div");
        playerEl.className = "modal-player";
        playerEl.dataset.source = chosen;
        playerEl.dataset.youtubeShape = shape;
        activePlayerEl = playerEl;

        modal.dataset.playerShape = chosen === "youtube" && shape === "wide" ? "wide" : "tall";

        const bar = document.createElement("div");
        bar.className = "modal-player__bar";
        playerBar = bar;

        if (available.length > 1) {
            const sourcesWrap = document.createElement("div");
            sourcesWrap.className = "player__sources";
            sourcesWrap.setAttribute("role", "group");
            sourcesWrap.setAttribute("aria-label", "Watch on");

            const label = document.createElement("span");
            label.className = "player__sources-label";
            label.textContent = "Watch on";
            sourcesWrap.append(label);

            available.forEach((source, index) => {
                if (index > 0) {
                    const divider = document.createElement("span");
                    divider.className = "player__divider";
                    divider.setAttribute("aria-hidden", "true");
                    divider.textContent = "|";
                    sourcesWrap.append(divider);
                }

                const button = document.createElement("button");
                button.type = "button";
                button.className = "player__source";
                button.dataset.modalSourceButton = source;
                button.setAttribute("aria-pressed", String(source === chosen));
                button.textContent = NAMES[source];
                button.addEventListener("click", () => {
                    switchSource(source);
                    savePreference(source);
                });
                sourceButtons.push(button);
                sourcesWrap.append(button);
            });

            bar.append(sourcesWrap);
        } else {
            onlyLine = document.createElement("p");
            onlyLine.className = "video-modal__only";
            onlyLine.textContent = `Only on ${NAMES[defaultSource]}`;
            bar.append(onlyLine);
        }

        const frame = document.createElement("div");
        frame.className = "modal-player__frame";

        const poster = document.createElement("img");
        poster.className = "modal-player__poster";
        poster.src = posterSrcFor(video);
        poster.alt = "";
        frame.append(poster);

        const iframe = document.createElement("iframe");
        iframe.className = "modal-player__iframe";
        iframe.src = urls[chosen] ?? "";
        iframe.title = `${video.title} (${NAMES[chosen]})`;
        iframe.allow = "autoplay; clipboard-write; encrypted-media; picture-in-picture";
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        iframe.allowFullscreen = true;
        activeIframe = iframe;
        frame.append(iframe);

        playerEl.append(bar, frame);
        mediaColumn?.replaceChildren(playerEl);

        activeSource = chosen;
        sawInstagramMessage = false;
        shownAt = performance.now();
        updatePlayerState(chosen);
        updateOnlyNote(preferred);

        if (chosen === "instagram") {
            slowTimer = setTimeout(() => updatePlayerState("instagram"), 10000);
        }

        // Build details column
        const detailsNodes = [];
        const seriesParts = video.series
            ? catalog.videos
                .filter((item) => item.series === video.series)
                .sort((a, b) => (a.part ?? 0) - (b.part ?? 0))
            : [];
        const seriesName = video.series ? tagName(video.series, catalog.names) : "";

        if (video.series && seriesParts.length > 0) {
            const eyebrow = document.createElement("p");
            eyebrow.className = "video-modal__series";
            eyebrow.textContent = `${seriesName} · Part ${video.part} of ${seriesParts.length}`;
            detailsNodes.push(eyebrow);
        }

        const titleEl = document.createElement("h2");
        titleEl.className = "video-modal__title";
        titleEl.id = "video-modal-title";
        titleEl.textContent = video.series ? stripSeriesPrefix(video.title, seriesName) : video.title;
        detailsNodes.push(titleEl);

        const metaEl = document.createElement("p");
        metaEl.className = "video-modal__facts";
        const facts = [`Posted ${formatLongDate(video.datePosted)}`];
        if (video.length) {
            facts.push(video.length);
        }
        metaEl.textContent = facts.join(" · ");
        detailsNodes.push(metaEl);

        // Actions row (Copy link + Open on YouTube/Instagram)
        const actions = document.createElement("div");
        actions.className = "video-modal__actions";

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "button button--light";
        copyBtn.setAttribute("data-modal-copy", "");
        const restCopyLabel = mode === "share" ? "Share link" : "Copy link";
        copyBtn.textContent = restCopyLabel;

        const copyStatus = document.createElement("span");
        copyStatus.className = "visually-hidden";
        copyStatus.setAttribute("role", "status");

        copyBtn.addEventListener("click", async () => {
            const targetUrl = videoShareUrl(
                window.location.href,
                video.id,
                activeAvailable.length > 1 ? activeSource : "",
                activeDefaultSource
            );
            let message = "";

            if (mode === "share") {
                try {
                    await navigator.share({ title: video.title, url: targetUrl });
                    message = "Link shared";
                } catch (error) {
                    if (error?.name === "AbortError") {
                        return;
                    }
                }
            }

            if (!message) {
                const copied = await copyText(targetUrl);
                message = copied ? "Link copied" : "Copy failed";
            }

            copyBtn.textContent = message;
            copyStatus.textContent = message;
            clearTimeout(copyTimer);
            copyTimer = setTimeout(() => {
                copyBtn.textContent = restCopyLabel;
                copyStatus.textContent = "";
            }, 3000);
        });
        actions.append(copyBtn, copyStatus);

        if (video.youtube) {
            const ytLink = document.createElement("a");
            ytLink.className = "button player-band__open";
            ytLink.href = video.youtube;
            ytLink.target = "_blank";
            ytLink.rel = "noopener noreferrer";
            ytLink.textContent = "Open on YouTube";
            actions.append(ytLink);
        }

        if (video.instagram) {
            const igLink = document.createElement("a");
            igLink.className = "button player-band__open";
            igLink.href = video.instagram;
            igLink.target = "_blank";
            igLink.rel = "noopener noreferrer";
            igLink.textContent = "Open on Instagram";
            actions.append(igLink);
        }

        detailsNodes.push(actions);

        // Caption paragraphs
        if (usableCaption(video)) {
            const captionWrap = document.createElement("div");
            captionWrap.className = "video-modal__caption";

            const blocks = video.description
                .replace(/\r\n?/g, "\n")
                .split(/\n\s*\n/)
                .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean))
                .filter((lines) => lines.length > 0);

            for (const lines of blocks) {
                const paragraph = document.createElement("p");
                lines.forEach((line, index) => {
                    if (index > 0) {
                        paragraph.append(document.createElement("br"));
                    }
                    appendLinkified(paragraph, line);
                });
                captionWrap.append(paragraph);
            }

            detailsNodes.push(captionWrap);
        }

        // Series prev / next navigation inside modal
        if (seriesParts.length > 1) {
            const currentIndex = seriesParts.findIndex((item) => item.id === video.id);
            const previous = currentIndex > 0 ? seriesParts[currentIndex - 1] : null;
            const next = currentIndex >= 0 && currentIndex < seriesParts.length - 1 ? seriesParts[currentIndex + 1] : null;

            if (previous || next) {
                const steps = document.createElement("div");
                steps.className = "video-modal__steps";
                steps.setAttribute("role", "group");
                steps.setAttribute("aria-label", `${seriesName} parts`);

                if (previous) {
                    const prevBtn = document.createElement("button");
                    prevBtn.type = "button";
                    prevBtn.className = "video-modal__step";
                    prevBtn.textContent = `Previous: Part ${previous.part}`;
                    prevBtn.addEventListener("click", () => renderVideo(previous, catalog, { historyMode: "replace" }));
                    steps.append(prevBtn);
                }

                if (next) {
                    const nextBtn = document.createElement("button");
                    nextBtn.type = "button";
                    nextBtn.className = "video-modal__step video-modal__step--next";
                    nextBtn.textContent = `Next: Part ${next.part}`;
                    nextBtn.addEventListener("click", () => renderVideo(next, catalog, { historyMode: "replace" }));
                    steps.append(nextBtn);
                }

                detailsNodes.push(steps);
            }
        }

        // Clickable topic chips (close modal + filter home catalog)
        if (video.tags?.length > 0) {
            const topicsWrap = document.createElement("div");
            topicsWrap.className = "video-modal__topics";

            for (const slug of video.tags) {
                const chip = document.createElement("button");
                chip.type = "button";
                chip.className = "video-modal__topic";
                chip.dataset.modalTopic = slug;
                chip.textContent = tagName(slug, catalog.names);
                chip.addEventListener("click", () => {
                    lastTrigger = null;
                    closeModal({ syncUrl: true });
                    listHook?.selectTopic(slug);
                });
                topicsWrap.append(chip);
            }

            detailsNodes.push(topicsWrap);
        }

        // Credits
        if (video.attributions?.length > 0) {
            const credits = document.createElement("div");
            credits.className = "video-modal__credits";
            const creditsHead = document.createElement("p");
            creditsHead.className = "video-modal__credits-label";
            creditsHead.textContent = "Credits";
            const listEl = document.createElement("ul");
            listEl.className = "plain-list";

            for (const credit of video.attributions) {
                const item = document.createElement("li");
                appendLinkified(item, credit);
                listEl.append(item);
            }

            credits.append(creditsHead, listEl);
            detailsNodes.push(credits);
        }

        detailsColumn?.replaceChildren(...detailsNodes);
        if (detailsColumn) {
            detailsColumn.scrollTop = 0;
        }

        if (!modal.open) {
            isModalOpen = true;
            document.documentElement.classList.add("has-open-modal");
            modal.showModal();
            closeButton?.focus({ preventScroll: true });
        }

        if (historyMode !== "none") {
            const nextUrl = videoModalUrl(window.location.href, video.id);
            if (nextUrl !== window.location.href) {
                if (historyMode === "push") {
                    window.history.pushState({ modalVideo: video.id }, "", nextUrl);
                } else {
                    window.history.replaceState(window.history.state, "", nextUrl);
                }
            }
        }
    };

    /**
     * @param {string} id
     * @param {string | null} fallbackHref
     * @param {"push" | "replace" | "none"} historyMode
     */
    const openById = async (id, fallbackHref = null, historyMode = "push") => {
        try {
            const catalog = await loadCatalog();
            const video = catalog.byId.get(id);

            if (!video) {
                if (fallbackHref) {
                    window.location.assign(fallbackHref);
                }
                return;
            }

            renderVideo(video, catalog, { historyMode });
        } catch {
            if (fallbackHref) {
                window.location.assign(fallbackHref);
            }
        }
    };

    document.addEventListener("click", (event) => {
        const link = event.target instanceof Element ? /** @type {HTMLAnchorElement | null} */ (event.target.closest("[data-reel-link]")) : null;

        if (!link || !isPlainClick(event)) {
            return;
        }

        const match = (link.getAttribute("href") ?? "").match(/videos\/([^/]+)\/?$/);

        if (!match) {
            return;
        }

        event.preventDefault();
        lastTrigger = link;
        openById(match[1], link.href, "push");
    });

    window.addEventListener("popstate", () => {
        const id = readVideoParam(window.location.search);

        if (id) {
            openById(id, null, "none");
        } else if (dialog?.open) {
            closeModal({ syncUrl: false });
        }
    });

    const initialVideo = readVideoParam(window.location.search);
    if (initialVideo) {
        openById(initialVideo, null, "none");
    }

    return {
        prefer: (source) => {
            if (!dialog?.open || !activeVideo) {
                return;
            }

            if (activeUrls[source]) {
                switchSource(source);
            }

            updateOnlyNote(source);
        }
    };
};
