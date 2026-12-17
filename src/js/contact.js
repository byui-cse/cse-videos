/**
 * "Be in a video" pitch form: validates the student's fields, opens a
 * pre-filled mailto draft addressed to the department media contact, and
 * offers one-click copy fallbacks for lab computers without a mail client.
 */
import { copyText } from "./share.js";

/**
 * Formats a clean email subject and body from the student's pitch.
 * @param {{ name: string, major?: string, category: string, details: string }} fields
 * @returns {{ subject: string, body: string, plainText: string }}
 */
export const buildPitchMessage = ({ name, major = "", category, details }) => {
    const cleanName = name.trim();
    const cleanMajor = major.trim();
    const cleanCategory = category.trim() || "Video idea";
    const cleanDetails = details.trim();
    const subject = `CSE Instagram video idea: ${cleanCategory} (${cleanName})`;
    const lines = [
        "Hi BYU-Idaho CSE media team,",
        "",
        "I'd like to be featured in an upcoming @byui.cse Instagram video.",
        "",
        `Name: ${cleanName}`,
        ...(cleanMajor ? [`Major / year: ${cleanMajor}`] : []),
        `Topic: ${cleanCategory}`,
        "",
        "Details:",
        cleanDetails
    ];
    const body = lines.join("\n");

    return {
        subject,
        body,
        plainText: `Subject: ${subject}\n\n${body}`
    };
};

/**
 * Builds a properly encoded mailto: URL from the student's pitch.
 * @param {{ recipient: string, name: string, major?: string, category: string, details: string }} options
 * @returns {string}
 */
export const buildPitchMailto = ({ recipient, name, major = "", category, details }) => {
    const { subject, body } = buildPitchMessage({ name, major, category, details });
    return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

export const initContact = () => {
    const form = /** @type {HTMLFormElement | null} */ (document.querySelector("[data-contact-form]"));
    const copyEmailBtn = /** @type {HTMLButtonElement | null} */ (document.querySelector("[data-copy-email]"));

    if (copyEmailBtn) {
        const email = copyEmailBtn.dataset.copyEmail ?? "";
        const status = document.querySelector("[data-copy-email-status]");
        const restLabel = copyEmailBtn.textContent ?? "Copy email";
        let emailTimer;

        copyEmailBtn.addEventListener("click", async () => {
            const copied = await copyText(email);
            const message = copied ? "Email copied" : "Copy failed";
            copyEmailBtn.textContent = message;
            if (status) {
                status.textContent = copied ? `${email} copied to clipboard.` : "Could not copy email address.";
            }
            clearTimeout(emailTimer);
            emailTimer = setTimeout(() => {
                copyEmailBtn.textContent = restLabel;
                if (status) {
                    status.textContent = "";
                }
            }, 3000);
        });
    }

    if (!form) {
        return;
    }

    const recipient = form.dataset.recipient ?? "mac21048@byui.edu";
    const nameInput = /** @type {HTMLInputElement | null} */ (form.querySelector("#pitch-name"));
    const majorInput = /** @type {HTMLInputElement | null} */ (form.querySelector("#pitch-major"));
    const detailsInput = /** @type {HTMLTextAreaElement | null} */ (form.querySelector("#pitch-details"));
    const feedback = /** @type {HTMLElement | null} */ (form.querySelector("[data-contact-feedback]"));
    const copyPitchBtn = /** @type {HTMLButtonElement | null} */ (form.querySelector("[data-copy-pitch]"));
    let copyTimer;

    const readFields = () => {
        const checked = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="category"]:checked'));
        return {
            name: nameInput?.value.trim() ?? "",
            major: majorInput?.value.trim() ?? "",
            category: checked?.value ?? "Student project showcase",
            details: detailsInput?.value.trim() ?? ""
        };
    };

    /**
     * @param {"error" | "success"} kind
     * @param {string} message
     * @param {string | null} [mailtoHref]
     */
    const showFeedback = (kind, message, mailtoHref = null) => {
        if (!feedback) {
            return;
        }

        feedback.hidden = false;
        feedback.dataset.kind = kind;
        feedback.replaceChildren(document.createTextNode(message));

        if (mailtoHref) {
            feedback.append(document.createTextNode(" "));
            const link = document.createElement("a");
            link.href = mailtoHref;
            link.textContent = "Open email draft again";
            feedback.append(link);
            feedback.append(document.createTextNode("."));
        }
    };

    const validate = () => {
        const fields = readFields();
        const missing = [];

        if (!fields.name && nameInput) {
            missing.push({ input: nameInput, label: "your name" });
        }

        if (!fields.details && detailsInput) {
            missing.push({ input: detailsInput, label: "a quick note about your idea" });
        }

        nameInput?.setAttribute("aria-invalid", String(!fields.name));
        detailsInput?.setAttribute("aria-invalid", String(!fields.details));

        if (missing.length > 0) {
            const prompt = missing.length === 2
                ? "Add your name and a quick note about your video idea first."
                : `Add ${missing[0].label} first.`;
            showFeedback("error", prompt);
            missing[0].input.focus();
            return null;
        }

        return fields;
    };

    for (const input of [nameInput, detailsInput]) {
        input?.addEventListener("input", () => {
            if (input.value.trim() !== "") {
                input.removeAttribute("aria-invalid");
            }
        });
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const fields = validate();

        if (!fields) {
            return;
        }

        const mailto = buildPitchMailto({ recipient, ...fields });
        showFeedback(
            "success",
            `Your email draft to ${recipient} is ready. On a campus computer? Use Copy message instead.`,
            mailto
        );

        // Trigger mailto via an anchor rather than form action so form-action 'self' stays strict.
        const launcher = document.createElement("a");
        launcher.href = mailto;
        launcher.className = "visually-hidden";
        document.body.append(launcher);
        launcher.click();
        launcher.remove();
    });

    if (copyPitchBtn) {
        const restLabel = copyPitchBtn.textContent ?? "Copy message";

        copyPitchBtn.addEventListener("click", async () => {
            const fields = validate();

            if (!fields) {
                return;
            }

            const { plainText } = buildPitchMessage(fields);
            const copied = await copyText(`To: ${recipient}\n${plainText}`);

            if (copied) {
                copyPitchBtn.textContent = "Message copied";
                showFeedback("success", `Copied your message for ${recipient}. Paste it into Outlook or Gmail.`);
            } else {
                showFeedback("error", `Couldn't copy automatically. Email ${recipient} directly below.`);
            }

            clearTimeout(copyTimer);
            copyTimer = setTimeout(() => {
                copyPitchBtn.textContent = restLabel;
            }, 3000);
        });
    }
};
