/**
 * The front-page terminal: same commands as the SSH server (src/terminal/commands.ts),
 * rendered into the DOM with textContent (no HTML injection).
 */
import { PROMPT_HOST, PROMPT_USER, complete, run, type Line } from "../terminal/commands.ts";

const HISTORY_KEY = "terminal-history";

function renderLine(line: Line): HTMLDivElement {
  const row = document.createElement("div");
  row.className = "term-line";
  if (line.label === undefined) {
    row.append(...line.map(renderSpan));
    return row;
  }
  // Two-column row: label cell + text cell (see .term-row in global.css).
  row.classList.add("term-row");
  row.style.setProperty("--hang", `${line.hang}ch`);
  const label = document.createElement("span");
  const text = document.createElement("span");
  label.className = "col-label";
  text.className = "col-text";
  label.append(...line.slice(0, line.label).map(renderSpan));
  text.append(...line.slice(line.label).map(renderSpan));
  row.append(label, text);
  return row;
}

function renderSpan(span: Line[number]): HTMLElement {
  let element: HTMLElement;
  if (span.run) {
    element = document.createElement("button");
    (element as HTMLButtonElement).type = "button";
    element.dataset.run = span.run;
  } else if (span.href) {
    const anchor = document.createElement("a");
    anchor.href = span.href;
    if (span.href.startsWith("http")) {
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
    }
    element = anchor;
  } else {
    element = document.createElement("span");
  }
  element.className = span.tone ? `t t-${span.tone}` : "t";
  element.textContent = span.text;
  return element;
}

export function startTerminal(root: HTMLElement): void {
  const screen = root.querySelector<HTMLElement>("[data-terminal-screen]")!;
  const output = root.querySelector<HTMLElement>("[data-terminal-output]")!;
  const form = root.querySelector<HTMLFormElement>("[data-terminal-form]")!;
  const input = form.querySelector<HTMLInputElement>("input")!;

  let history: string[] = [];
  try {
    history = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? "[]");
  } catch {}
  let cursor = history.length;

  const scrollToEnd = () => (screen.scrollTop = screen.scrollHeight);

  const echo = (command: string): Line => [
    { text: `${PROMPT_USER}@`, tone: "muted" },
    { text: PROMPT_HOST, tone: "accent2" },
    { text: ":~$ ", tone: "muted" },
    { text: command },
  ];

  const execute = (command: string) => {
    const result = run(command, "web");
    if (result.clear) output.replaceChildren();
    else output.append(renderLine(echo(command)));
    for (const line of result.lines) output.append(renderLine(line));
    if (command.trim()) {
      history = [...history.filter((entry) => entry !== command), command].slice(-50);
      try {
        sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      } catch {}
    }
    cursor = history.length;
    if (result.open) window.open(result.open, "_blank", "noopener");
    scrollToEnd();
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const command = input.value;
    input.value = "";
    execute(command);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowUp" && history.length > 0) {
      event.preventDefault();
      cursor = Math.max(0, cursor - 1);
      input.value = history[cursor] ?? "";
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      cursor = Math.min(history.length, cursor + 1);
      input.value = history[cursor] ?? "";
    } else if (event.key === "Tab") {
      const matches = complete(input.value.trim(), "web");
      if (matches.length === 0) return;
      event.preventDefault();
      if (matches.length === 1) input.value = `${matches[0]} `;
      else output.append(renderLine(echo(input.value)), renderLine([{ text: matches.join("   "), tone: "muted" }]));
      scrollToEnd();
    } else if (event.key === "l" && event.ctrlKey) {
      event.preventDefault();
      output.replaceChildren();
    }
  });

  screen.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    // Clickable commands in the output run like typed ones.
    const button = target.closest<HTMLButtonElement>("button[data-run]");
    if (button) {
      execute(button.dataset.run ?? "");
      return;
    }
    // Otherwise focus the prompt, unless the visitor is following a link or selecting text.
    if (target.closest("a") || window.getSelection()?.toString()) return;
    input.focus({ preventScroll: true });
  });

  // Focus on desktop only: on phones it would pop the keyboard over the page.
  if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
}
