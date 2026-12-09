/**
 * The terminal: commands and what they print. Shared by the front page (rendered as HTML)
 * and the SSH server (rendered as ANSI), so both always say the same thing.
 *
 * Output is a list of lines; a line is a list of styled spans. Over SSH, text is wrapped to
 * WIDTH columns so it fits an 80-column terminal. On the web it isn't: the browser wraps it,
 * and two-column rows (see `row`) keep a real label column that stacks on small screens.
 */
import { SITE_URL, SSH_HOST, SSH_LIVE, approach, contact, experience, profile, projects, stack } from "./profile.ts";

export type Tone = "accent" | "accent2" | "muted" | "bold" | "link" | "cmd" | "warn";

export interface Span {
  text: string;
  tone?: Tone;
  href?: string;
  /** Web only: clicking the span runs this command. */
  run?: string;
}

/**
 * Web only, set on two-column rows: `label` is how many leading spans form the label column
 * (0 for a continuation row), and `hang` is that column's width including the 2-column margin.
 */
export type Line = Span[] & { label?: number; hang?: number };

export type Surface = "web" | "ssh";

export interface Result {
  lines: Line[];
  /** Clear the screen before printing. */
  clear?: boolean;
  /** End the session (SSH) after printing. */
  exit?: boolean;
  /** Web only: open this URL in a new tab. */
  open?: string;
}

interface Command {
  summary: string;
  hidden?: boolean;
  run: (args: string[], surface: Surface) => Result;
}

export const PROMPT_USER = "guest";
export const PROMPT_HOST = "didierh.dev";

const WIDTH = 72;

// ─── Helpers ──────────────────────────────────────────────────

const s = (text: string, tone?: Tone): Span => (tone ? { text, tone } : { text });
const link = (text: string, href: string): Span => ({ text, tone: "link", href });
const cmd = (name: string): Span => ({ text: name, tone: "cmd", run: name });
const blank: Line = [];
/** Every output is framed by one blank line above and below. */
const out = (...lines: Line[]): Result => ({ lines: [blank, ...lines, blank] });

/** Wraps plain text to `width` columns, each line prefixed with `indent`. */
export function wrap(text: string, width = WIDTH, indent = ""): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    if (current && indent.length + current.length + 1 + word.length > width) {
      lines.push(indent + current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(indent + current);
  return lines;
}

/** Indented text: wrapped here for SSH, left to the browser (with a hanging indent) on the web. */
const paragraph = (text: string, surface: Surface, tone?: Tone): Line[] =>
  surface === "web" ? [[s(`  ${text}`, tone)]] : wrap(text, WIDTH, "  ").map((line) => [s(line, tone)]);

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/**
 * A two-column row: a label `width` columns wide (or none, to continue the row above), then text.
 * SSH: padded, and a single plain text span is wrapped so it stays aligned under itself.
 * Web: the label gets its own cell and the browser wraps the text; on small screens the label
 * stacks above the text (.term-row in global.css).
 */
const row = (surface: Surface, width: number, label: Span | null, text: Span[]): Line[] => {
  if (surface === "web") return [Object.assign(label ? [label, ...text] : [...text], { label: label ? 1 : 0, hang: width + 2 })];
  const pad = (span: Span | null): Span => ({ ...(span ?? {}), text: `  ${(span?.text ?? "").padEnd(width)}` });
  const [only] = text;
  if (text.length !== 1 || !only || only.href || only.run) return [[pad(label), ...text]];
  const [first = "", ...rest] = wrap(only.text, WIDTH - 2 - width);
  return [[pad(label), { ...only, text: first }], ...rest.map((line): Line => [pad(null), { ...only, text: line }])];
};

const MENU = ["about", "experience", "products", "approach", "contact"];

const menu = (): Line => [s("  "), ...MENU.flatMap((name, index) => (index === 0 ? [cmd(name)] : [s("  ·  ", "muted"), cmd(name)]))];

// ─── Welcome ──────────────────────────────────────────────────

/** Shown on connect and on the front page. */
export function welcome(surface: Surface): Line[] {
  return [
    blank,
    [s(`  ${profile.name}`, "bold")],
    [s(`  ${profile.role} · ${profile.location}`, "muted")],
    [s(`  ${profile.now}`, "muted")],
    blank,
    ...paragraph(profile.intro, surface),
    blank,
    menu(),
    blank,
  ];
}

// ─── Commands ─────────────────────────────────────────────────

const commands: Record<string, Command> = {
  about: {
    summary: "who I am",
    run: (_args, surface) => out(...profile.about.flatMap((text, index) => (index === 0 ? paragraph(text, surface) : [blank, ...paragraph(text, surface)]))),
  },

  experience: {
    summary: "where I've worked",
    run: (_args, surface) =>
      out(
        ...experience.flatMap(({ years, company, role, summary }, index): Line[] => [
          ...(index > 0 ? [blank] : []),
          ...row(surface, 12, s(years, "muted"), [s(company.padEnd(16), "bold"), s(role, "accent")]),
          ...(summary ? row(surface, 12, null, [s(summary, "muted")]) : []),
        ]),
      ),
  },

  products: {
    summary: "what I've built and shipped",
    run: (_args, surface) =>
      out(
        ...projects.flatMap(({ name, url, tagline }, index): Line[] => [
          ...(index > 0 ? [blank] : []),
          ...row(surface, 18, s(name, "bold"), [link(hostOf(url), url)]),
          ...row(surface, 18, null, [s(tagline, "muted")]),
        ]),
      ),
  },

  approach: {
    summary: "how I work",
    run: (_args, surface) =>
      out(
        ...approach.flatMap(([label, text], index): Line[] => [...(index > 0 ? [blank] : []), ...row(surface, 13, s(label, "accent"), [s(text)])]),
        blank,
        ...row(surface, 13, s("stack", "accent"), [s(stack, "muted")]),
      ),
  },

  contact: {
    summary: "how to reach me",
    run: (_args, surface) =>
      out(
        ...row(surface, 10, s("email", "accent"), [link(contact.email, `mailto:${contact.email}`)]),
        ...row(surface, 10, s("linkedin", "accent"), [link(hostOf(contact.linkedin), contact.linkedin)]),
        ...row(surface, 10, s("github", "accent"), [link(hostOf(contact.github), contact.github)]),
      ),
  },

  ssh: {
    summary: "visit from your terminal",
    run: () => out([s("  $ ", "muted"), s(`ssh ${SSH_HOST}`, "cmd")]),
  },

  help: {
    summary: "list commands",
    run: (_args, surface) =>
      out(
        ...Object.entries(commands)
          .filter(([name, command]) => !command.hidden && offered(name, surface))
          .map(([name, command]): Line => [s("  "), cmd(name), s(`${" ".repeat(12 - name.length)}${command.summary}`, "muted")]),
      ),
  },

  clear: {
    summary: "clear the screen",
    run: () => ({ lines: [], clear: true }),
  },

  exit: {
    summary: "leave",
    run: (_args, surface) =>
      surface === "ssh"
        ? { lines: [blank, [s("  Thanks for stopping by. ", "muted"), link(hostOf(SITE_URL), SITE_URL)], blank], exit: true }
        : out([s("  Close the tab, or say hi first: "), cmd("contact")]),
  },

  // Hidden: for people who type terminal things.
  whoami: { summary: "", hidden: true, run: (_args, surface) => ({ lines: welcome(surface) }) },
  open: {
    summary: "",
    hidden: true,
    run: (args, surface) => {
      const target = args.join(" ").toLowerCase();
      const project = projects.find((candidate) => target && candidate.name.toLowerCase().startsWith(target)) ?? projects[Number(target) - 1];
      if (!project) return out([s("  usage: open <project>", "muted")]);
      return surface === "web" ? { ...out([s("  opening "), link(hostOf(project.url), project.url)]), open: project.url } : out([s("  "), link(project.url, project.url)]);
    },
  },
  ls: { summary: "", hidden: true, run: () => out([s("  about  experience  products  approach  contact", "muted")]) },
  sudo: { summary: "", hidden: true, run: () => out([s("  Nice try.", "warn")]) },
};

const ALIASES: Record<string, string> = {
  "?": "help",
  man: "help",
  work: "products",
  projects: "products",
  portfolio: "products",
  cv: "experience",
  resume: "experience",
  jobs: "experience",
  history: "experience",
  skills: "approach",
  stack: "approach",
  hire: "contact",
  email: "contact",
  quit: "exit",
  logout: "exit",
  cls: "clear",
  neofetch: "whoami",
};

/** `ssh` only makes sense on the web page, and only once the SSH server is hosted. */
const offered = (name: string, surface: Surface) => name !== "ssh" || (surface === "web" && SSH_LIVE);

export function complete(partial: string, surface: Surface): string[] {
  const names = Object.keys(commands).filter((name) => !commands[name]!.hidden && offered(name, surface));
  return partial ? names.filter((name) => name.startsWith(partial.toLowerCase())) : [];
}

/** Runs one line of input. */
export function run(input: string, surface: Surface): Result {
  const [rawName = "", ...args] = input.trim().split(/\s+/);
  if (!rawName) return { lines: [] };
  const lower = rawName.toLowerCase();
  const name = ALIASES[lower] ?? lower;
  const command = commands[name];
  if (!command || !offered(name, surface)) {
    return out([s(`  command not found: ${rawName.slice(0, 40)}`, "warn"), s("  ·  try ", "muted"), cmd("help")]);
  }
  return command.run(args, surface);
}
