/**
 * The "Be in a video" page: a quick pitch form that builds a pre-filled email
 * to the CSE media contact, with a one-click copy fallback for lab computers
 * and a direct mailto link that works without JavaScript.
 */
import { html, raw } from "../html.js";
import { breadcrumbs } from "../seo.js";
import { CONTACT_EMAIL, INSTAGRAM_URL, layout } from "./layout.js";

export const PITCH_TOPICS = [
    { value: "Student project showcase", hint: "Demo something you built for a class or on your own" },
    { value: "Internship experience", hint: "How you landed it or what the work was like" },
    { value: "Career or study advice", hint: "Tips for other CSE students on resumes, classes, or interviews" },
    { value: "Other idea", hint: "Club event, campus story, or another reel idea" }
];

const DEFAULT_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("CSE Instagram video idea")}`;

const ARROW = raw('<svg class="arrow-icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>');

/**
 * @param {import("./layout.js").Site} site
 * @returns {string}
 */
export const contactPage = (site) => {
    const root = "../";
    const body = html`<section class="page-band page-band--contact" aria-labelledby="page-title">
	<div class="container page-band__inner">
		<h1 class="page-band__title" id="page-title">Be in a CSE video</h1>
		<p class="page-band__meta">Built a project, finished an internship, or have advice for other students? Pitch an idea for @byui.cse on Instagram.</p>
	</div>
</section>

<section class="contact" aria-labelledby="pitch-heading">
	<div class="container contact__grid">
		<div class="contact-card">
			<h2 class="contact-card__title" id="pitch-heading">Pitch your video idea</h2>
			<p class="contact-card__lede">Fill this out to open a ready-to-send email, or copy the message to paste into Outlook or Gmail.</p>
			<form class="contact-form" method="get" action="./" novalidate data-contact-form data-recipient="${CONTACT_EMAIL}" data-needs-js hidden>
				<div class="contact-form__row">
					<div class="field">
						<label class="field__label" for="pitch-name">Your name <span class="field__req" aria-hidden="true">*</span></label>
						<input class="field__input" id="pitch-name" name="name" type="text" required autocomplete="name" placeholder="Jane Doe">
					</div>
					<div class="field">
						<label class="field__label" for="pitch-major">Major and year <span class="field__opt">(optional)</span></label>
						<input class="field__input" id="pitch-major" name="major" type="text" placeholder="Computer Science, Junior">
					</div>
				</div>
				<fieldset class="field pitch-fieldset">
					<legend class="field__label">What do you want to share?</legend>
					<div class="pitch-options">
						${PITCH_TOPICS.map((topic, index) => html`<label class="pitch-option">
							<input class="pitch-option__input" type="radio" name="category" value="${topic.value}"${index === 0 && raw(" checked")}>
							<span class="pitch-option__body">
								<span class="pitch-option__title">${topic.value}</span>
								<span class="pitch-option__hint">${topic.hint}</span>
							</span>
						</label>`)}
					</div>
				</fieldset>
				<div class="field">
					<label class="field__label" for="pitch-details">Tell us about it <span class="field__req" aria-hidden="true">*</span></label>
					<textarea class="field__input field__textarea" id="pitch-details" name="details" rows="4" required placeholder="Share a quick overview of your project, experience, or tip, plus any link if you have one."></textarea>
				</div>
				<p class="contact-form__feedback" data-contact-feedback role="status" hidden></p>
				<div class="contact-form__actions">
					<button class="button" type="submit">Open email to send</button>
					<button class="button button--light" type="button" data-copy-pitch>Copy message</button>
				</div>
			</form>
			<p class="contact-form__direct">Prefer to write directly? Email <a href="${DEFAULT_MAILTO}">${CONTACT_EMAIL}</a>.</p>
		</div>

		<aside class="contact-aside" aria-label="Submission details">
			<div class="contact-panel">
				<h2 class="contact-panel__title">Direct email</h2>
				<p class="contact-panel__email"><a href="${DEFAULT_MAILTO}">${CONTACT_EMAIL}</a></p>
				<p class="contact-panel__note">Submissions go straight to the CSE student media contact for @byui.cse.</p>
				<p class="contact-panel__action" data-needs-js hidden>
					<button class="button button--light" type="button" data-copy-email="${CONTACT_EMAIL}">Copy email</button>
					<span class="visually-hidden" data-copy-email-status role="status"></span>
				</p>
			</div>

			<div class="contact-panel">
				<h2 class="contact-panel__title">What makes a good reel</h2>
				<ul class="contact-tips">
					<li><strong>Short and focused.</strong> Most reels run 30 to 90 seconds around one project, story, or takeaway.</li>
					<li><strong>Show your work.</strong> A live demo, class project, internship insight, or quick interview works great.</li>
					<li><strong>Quick to film.</strong> We can record on campus in a few minutes, or use a clip you already filmed.</li>
				</ul>
				<div class="contact-panel__links">
					<a class="contact-panel__link" href="${INSTAGRAM_URL}">See examples on @byui.cse ${ARROW}</a>
					<a class="contact-panel__link" href="${root}">Browse all videos ${ARROW}</a>
				</div>
			</div>
		</aside>
	</div>
</section>`;

    return layout({
        site,
        root,
        path: "contact/",
        title: "Be in a video",
        description: "Pitch an idea to be featured in a BYU-Idaho CSE Instagram video.",
        body,
        current: "contact",
        structuredData: site.siteUrl ? [
            breadcrumbs([
                { name: "Videos", url: site.siteUrl },
                { name: "Be in a video", url: `${site.siteUrl}contact/` }
            ])
        ] : []
    });
};
