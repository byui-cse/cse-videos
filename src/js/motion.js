/**
 * Full motion choreography on top of a complete static page:
 * - Subtle differential scroll parallax on the three hero showcase reels
 * - Tactile fine-pointer perspective tilt on the hero showcase reels
 * - Scroll-triggered wave reveals for below-the-fold catalog cards
 * - Staggered Career Quest five-part cascade with progress rail draw
 *
 * Every motion stays strictly inside prefers-reduced-motion: no-preference,
 * reveals immediately on keyboard focusin, and runs at compositor frame rates.
 */
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/**
 * Scroll-linked differential vertical glide on the three staggered showcase
 * reels while the hero crosses the viewport (desktop only).
 */
const initShowcaseParallax = () => {
    const hero = document.querySelector(".hero");
    const items = /** @type {HTMLElement[]} */ ([...document.querySelectorAll("[data-showcase-item]")]);

    if (!hero || items.length === 0) {
        return;
    }

    const speeds = [-22, 18, -12];
    let rafId = 0;

    const render = () => {
        rafId = 0;

        if (window.innerWidth < 960) {
            for (const item of items) {
                item.style.transform = "";
            }
            return;
        }

        const rect = hero.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) {
            return;
        }

        const progress = Math.max(0, Math.min(1, -rect.top / Math.max(rect.height, 1)));

        items.forEach((item, index) => {
            const shift = (speeds[index] ?? 0) * progress;
            item.style.transform = shift === 0 ? "" : `translate3d(0, ${shift.toFixed(1)}px, 0)`;
        });
    };

    const schedule = () => {
        if (!rafId) {
            rafId = window.requestAnimationFrame(render);
        }
    };

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
};

/**
 * Tactile fine-pointer tilt on the hero showcase reels.
 */
const initShowcaseTilt = () => {
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) {
        return;
    }

    const links = /** @type {HTMLElement[]} */ ([...document.querySelectorAll(".showcase__link")]);

    for (const link of links) {
        link.addEventListener("pointermove", (event) => {
            const rect = link.getBoundingClientRect();
            const nx = (event.clientX - rect.left) / rect.width - 0.5;
            const ny = (event.clientY - rect.top) / rect.height - 0.5;
            const rx = (-ny * 5).toFixed(2);
            const ry = (nx * 5).toFixed(2);
            link.style.transform = `perspective(700px) translateY(-6px) scale(1.02) rotateX(${rx}deg) rotateY(${ry}deg)`;
        });

        link.addEventListener("pointerleave", () => {
            link.style.transform = "";
        });
    }
};

/**
 * Wave reveal for below-the-fold catalog tiles as they enter the viewport.
 * Cards already visible on first paint never hide or delay.
 */
const initGridReveal = () => {
    const list = document.querySelector("[data-video-list]");

    if (!list || !("IntersectionObserver" in window) || typeof Element.prototype.animate !== "function") {
        return;
    }

    const tiles = /** @type {HTMLElement[]} */ ([...list.querySelectorAll(":scope > .tile")]);
    const waiting = tiles.filter((tile) => !tile.hidden && tile.getBoundingClientRect().top > window.innerHeight + 24);

    if (waiting.length === 0) {
        return;
    }

    for (const tile of waiting) {
        tile.classList.add("is-scroll-waiting");
    }

    const observer = new IntersectionObserver((entries) => {
        const entering = entries
            .filter((entry) => entry.isIntersecting)
            .map((entry) => /** @type {HTMLElement} */ (entry.target))
            .filter((tile) => tile.classList.contains("is-scroll-waiting"));

        if (entering.length === 0) {
            return;
        }

        entering.forEach((tile, index) => {
            observer.unobserve(tile);
            tile.classList.remove("is-scroll-waiting");
            tile.animate(
                [
                    { opacity: 0, transform: "translateY(20px) scale(0.98)" },
                    { opacity: 1, transform: "none" }
                ],
                { duration: 440, delay: Math.min(index * 45, 270), easing: EASE, fill: "backwards" }
            );
        });
    }, { rootMargin: "0px 0px -6% 0px" });

    for (const tile of waiting) {
        observer.observe(tile);
    }

    list.addEventListener("focusin", (event) => {
        const tile = event.target instanceof Element ? event.target.closest(".tile.is-scroll-waiting") : null;
        if (tile) {
            observer.unobserve(tile);
            tile.classList.remove("is-scroll-waiting");
        }
    });
};

/**
 * Staggered five-part reveal and progress rail draw for Career Quest.
 */
const initQuestReveal = () => {
    const boards = document.querySelector("[data-quest-boards]");
    const track = document.querySelector("[data-quest-track]");

    if (!boards || !("IntersectionObserver" in window) || boards.getBoundingClientRect().top < window.innerHeight) {
        return;
    }

    boards.classList.add("is-waiting");
    track?.classList.add("is-waiting");

    const reveal = () => {
        observer.disconnect();

        if (!boards.classList.contains("is-waiting")) {
            return;
        }

        track?.classList.remove("is-waiting");

        if (typeof Element.prototype.animate === "function") {
            [...boards.children].forEach((board, index) => {
                board.animate(
                    [
                        { opacity: 0, transform: "translateY(24px) scale(0.96)" },
                        { opacity: 1, transform: "none" }
                    ],
                    { duration: 520, delay: index * 75, easing: EASE, fill: "backwards" }
                );
            });
        }

        boards.classList.remove("is-waiting");
    };

    const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
            reveal();
        }
    }, { rootMargin: "0px 0px -12% 0px" });

    observer.observe(boards);

    boards.addEventListener("focusin", () => {
        observer.disconnect();
        track?.classList.remove("is-waiting");
        boards.classList.remove("is-waiting");
    });
};

/**
 * Keeps keyboard-focused Career Quest boards aligned inside the mobile swipe row.
 */
const initBoardFocus = () => {
    const boards = document.querySelector("[data-quest-boards]");
    const byKeyboard = (target) => {
        try {
            return target.matches(":focus-visible");
        } catch {
            return true;
        }
    };

    boards?.addEventListener("focusin", (event) => {
        const target = /** @type {Element} */ (event.target);
        const board = target.closest(".board");

        if (!board || boards.scrollWidth <= boards.clientWidth || !byKeyboard(target)) {
            return;
        }

        board.scrollIntoView({ block: "nearest", inline: "start" });
    });
};

export const initMotion = () => {
    initBoardFocus();

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    initShowcaseParallax();
    initShowcaseTilt();
    initGridReveal();
    initQuestReveal();
};
