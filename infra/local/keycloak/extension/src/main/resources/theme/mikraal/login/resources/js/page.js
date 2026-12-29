// What the pages do besides HTML. Without it they still work: the password is not shown, the countdown does not move and the
// person reloads the page after opening the link in another tab.
import { checkAuthSession, startSessionPolling } from "./authChecker.js";

const { attempt, signedIn } = document.body.dataset;
if (attempt) checkAuthSession(attempt);
if (signedIn) startSessionPolling(signedIn);

// Reloading after sending a form asks for the same page instead of sending it again. Keycloak does it with a script written in
// the page, which our content security policy does not let run.
const here = document.querySelector("[data-here]")?.dataset.here ?? document.forms[0]?.action;
if (here?.includes("/login-actions/") && location.pathname.includes("/login-actions/")) {
  const url = new URL(here);
  url.searchParams.delete("session_code");
  history.replaceState({}, "", url);
}

for (const button of document.querySelectorAll("[data-reveal]")) {
  const input = document.getElementById(button.getAttribute("aria-controls"));
  button.hidden = false;
  button.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.setAttribute("aria-pressed", String(show));
  });
  // Sent as a password, whatever it looked like: so the browser offers to save it.
  input.form?.addEventListener("submit", () => {
    input.type = "password";
  });
}

// One sending at a time, and it is said.
for (const form of document.forms) {
  form.addEventListener("submit", (event) => {
    if (form.dataset.sent) return event.preventDefault();
    form.dataset.sent = "yes";
    const button = event.submitter;
    if (!button?.dataset.busy) return;
    button.dataset.label = button.querySelector("span").textContent;
    button.setAttribute("aria-busy", "true");
    button.querySelector("span").textContent = button.dataset.busy;
  });
}
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  for (const form of document.forms) delete form.dataset.sent;
  for (const button of document.querySelectorAll("[data-label]")) {
    button.removeAttribute("aria-busy");
    button.querySelector("span").textContent = button.dataset.label;
  }
});

const wait = document.querySelector("[data-seconds-left]");
if (wait) {
  const until = Date.now() + Number(wait.dataset.secondsLeft) * 1000;
  const button = document.getElementById(wait.dataset.then);
  const tick = () => {
    const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    wait.hidden = left === 0;
    button.hidden = left > 0;
    wait.textContent = wait.dataset.text.replace("{time}", `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`);
    if (left > 0) setTimeout(tick, 250);
  };
  tick();
}

// As KeyboardInset in the app: on iPhone the keyboard covers the page instead of shrinking it.
const view = window.visualViewport;
if (view) {
  const inset = () => {
    const covered = Math.max(0, window.innerHeight - view.height - view.offsetTop);
    document.documentElement.style.setProperty("--teclado", `${Math.round(covered)}px`);
  };
  inset();
  view.addEventListener("resize", inset);
  view.addEventListener("scroll", inset);
}
