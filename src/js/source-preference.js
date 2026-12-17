/**
 * "Play videos on" in the header: a site-wide, soft choice of player. Videos
 * open on it when they have it (src/js/player.js), and on a video page with
 * both players it switches the one playing.
 */
import { onPreferenceChange, readPreference, savePreference } from "./preference.js";

/**
 * @param {Array<{ prefer: (source: string) => void } | null> | { prefer: (source: string) => void } | null} players active players on this page
 */
export const initSourcePreference = (players) => {
    const control = document.querySelector("[data-source-preference]");

    if (!control) {
        return;
    }

    const targets = (Array.isArray(players) ? players : [players]).filter(Boolean);
    const buttons = [...control.querySelectorAll("[data-preference-button]")];

    /** @param {string | null} source */
    const mark = (source) => {
        for (const button of buttons) {
            button.setAttribute("aria-pressed", String(button.getAttribute("data-preference-button") === source));
        }
    };

    mark(readPreference());
    // The player's own Watch on buttons save a preference too.
    onPreferenceChange(mark);

    for (const button of buttons) {
        button.addEventListener("click", () => {
            const source = button.getAttribute("data-preference-button") ?? "";
            savePreference(source);
            for (const target of targets) {
                target.prefer(source);
            }
        });
    }
};
