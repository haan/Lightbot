import i18next from "i18next";
import { applyTranslations } from "../lightbot/lightbot.view.canvas.ui.translate.js";
import { feedbackTranslations } from "./translations.js";
import markup from "./feedback.html?raw";
import "./feedback.css";

export function initFeedback(dialogs) {
  const endpoint = import.meta.env.VITE_FEEDBACK_URL?.trim();
  const configured = /^https:\/\/form\.taxi\/s\/[\w-]+\/?$/.test(endpoint);
  if (!configured && !import.meta.env.DEV) return;

  for (const [language, strings] of Object.entries(feedbackTranslations)) {
    i18next.addResourceBundle(language, "feedback", strings);
  }
  const template = document.createElement("template");
  template.innerHTML = markup;
  applyTranslations(template.content);
  const link = template.content.querySelector(".feedback-link");
  const dialog = template.content.querySelector("dialog");
  document.getElementById("credits").prepend(link);
  document.getElementById("lightbot").append(dialog);

  const form = dialog.querySelector("form");
  const message = form.elements.message;
  const email = form.elements.email;
  const submit = form.querySelector('[type="submit"]');
  const error = form.querySelector('[role="alert"]');
  const success = dialog.querySelector(".feedback-success");
  let pending;

  form.querySelector(".feedback-notice").hidden = configured;
  submit.disabled = !configured;
  link.addEventListener("click", () => dialogs.open(dialog.id));
  const close = () => dialogs.close(dialog.id);
  dialog.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", close));
  // The dialog lives outside the welcome screen, so hiding that screen alone won't close it.
  window.addEventListener("popstate", close);
  window.addEventListener("hashchange", close);
  window.addEventListener("pagehide", close);

  function setSending(sending) {
    message.readOnly = email.readOnly = sending;
    submit.disabled = sending || !configured;
    submit.firstElementChild.hidden = sending;
    submit.lastElementChild.hidden = !sending;
  }

  // Shared classroom devices should never show the previous teacher's draft.
  dialog.addEventListener("close", () => {
    pending?.abort();
    pending = null;
    setSending(false);
    form.reset();
    message.setCustomValidity("");
    error.hidden = success.hidden = true;
    form.hidden = false;
  });

  message.addEventListener("input", () => message.setCustomValidity(""));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!configured || pending || form.hidden) return;
    if (!message.value.trim()) {
      message.setCustomValidity(i18next.t("feedback:empty"));
      message.reportValidity();
      return;
    }

    const body = new FormData(form);
    body.set("message", message.value.trim());
    if (!email.value) body.delete("email");
    const request = new AbortController();
    pending = request;
    const timeout = setTimeout(() => request.abort(), 15000);
    error.hidden = true;
    setSending(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "omit",
        redirect: "error",
        body,
        signal: request.signal,
      });
      if (response.status !== 200 || (await response.json()).success !== true) {
        throw new Error("Feedback submission was not confirmed");
      }
      if (pending !== request) return;
      form.reset();
      form.hidden = true;
      success.hidden = false;
      success.querySelector('[role="status"]').focus();
    } catch {
      if (pending !== request) return;
      error.hidden = false;
      error.scrollIntoView({ block: "nearest" });
    } finally {
      clearTimeout(timeout);
      if (pending === request) {
        pending = null;
        setSending(false);
      }
    }
  });
}
