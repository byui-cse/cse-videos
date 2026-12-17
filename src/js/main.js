/**
 * Every page loads this. The pages are complete without it; it adds search,
 * topic filtering, sorting, the in-page video modal, the link buttons, the
 * player controls, the choice of player, the pitch form, and motion.
 */
import { initBack } from "./back.js";
import { initContact } from "./contact.js";
import { initList } from "./list.js";
import { initModal } from "./modal.js";
import { initMotion } from "./motion.js";
import { initPlayer } from "./player.js";
import { initShare } from "./share.js";
import { initSourcePreference } from "./source-preference.js";
import { initReelTransition } from "./transition.js";

for (const element of document.querySelectorAll("[data-needs-js]")) {
    element.hidden = false;
}

const listHook = initList();
const modalHook = initModal(listHook);
const playerHook = initPlayer();

initShare();
initSourcePreference([playerHook, modalHook]);
initBack();
initContact();
initMotion();
initReelTransition();
