/**
 * The pages of the site, built from the video list:
 *   index.html             hero, search, topic chips, video catalog, featured series
 *   contact/index.html     student submission page for CSE Instagram videos
 *   videos/<id>/index.html one video and its player (share links & no-JS fallback)
 *   404.html               for links that go nowhere
 * Each page is in lib/pages/. Links are relative, so the site works at any
 * address.
 */
export { contactPage } from "./pages/contact.js";
export { homePage } from "./pages/home.js";
export { notFoundPage } from "./pages/not-found.js";
export { videoPage } from "./pages/video.js";
