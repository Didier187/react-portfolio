/**
 * The terminal: commands and what they print. Shared by the front page (rendered as HTML)
 * and the SSH server (rendered as ANSI), so both always say the same thing.
 *
 * Output is a list of lines; a line is a list of styled spans. Over SSH, text is wrapped to
 * WIDTH columns so it fits an 80-column terminal. On the web it isn't: the browser wraps it,
 * and `hang` keeps the wrapped part lined up under its column at any screen width.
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

/** `hang`: web only, the column that wrapped text lines up under (default 2). */
export type Line = Span[] & { hang?: number };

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
const hang = (columns: number, spans: Span[]): Line => Object.assign(spans, { hang: columns });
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

/** Text indented by `indent` columns: wrapped here for SSH, left to the browser on the web. */
const block = (text: string, indent: number, surface: Surface, tone?: Tone): Line[] =>
  surface === "web"
    ? [hang(indent, [s(" ".repeat(indent) + text, tone)])]
    : wrap(text, WIDTH, " ".repeat(indent)).map((line) => [s(line, tone)]);

const paragraph = (text: string, surface: Surface, tone?: Tone): Line[] => block(text, 2, surface, tone);

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** A label column and wrapped text that stays aligned under itself. */
const columns = (label: string, text: string, width: number, surface: Surface, labelTone: Tone, textTone?: Tone): Line[] => {
  if (surface === "web") return [hang(2 + width, [s(`  ${label.padEnd(width)}`, labelTone), s(text, textTone)])];
  const [first = "", ...rest] = wrap(text, WIDTH - 2 - width);
  return [
    [s(`  ${label.padEnd(width)}`, labelTone), s(first, textTone)],
    ...rest.map((line): Line => [s(`  ${" ".repeat(width)}`), s(line, textTone)]),
  ];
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
          hang(14, [s(`  ${years.padEnd(12)}`, "muted"), s(company.padEnd(16), "bold"), s(role, "accent")]),
          ...(summary ? block(summary, 14, surface, "muted") : []),
        ]),
      ),
  },

  products: {
    summary: "what I've built and shipped",
    run: (_args, surface) =>
      out(
        ...projects.flatMap(({ name, url, tagline }, index): Line[] => [
          ...(index > 0 ? [blank] : []),
          hang(20, [s(`  ${name.padEnd(18)}`, "bold"), link(hostOf(url), url)]),
          ...block(tagline, 20, surface, "muted"),
        ]),
      ),
  },

  approach: {
    summary: "how I work",
    run: (_args, surface) =>
      out(
        ...approach.flatMap(([label, text], index): Line[] => [...(index > 0 ? [blank] : []), ...columns(label, text, 13, surface, "accent")]),
        blank,
        ...columns("stack", stack, 13, surface, "accent", "muted"),
      ),
  },

  contact: {
    summary: "how to reach me",
    run: () =>
      out(
        [s("  email     ", "accent"), link(contact.email, `mailto:${contact.email}`)],
        [s("  linkedin  ", "accent"), link(hostOf(contact.linkedin), contact.linkedin)],
        [s("  github    ", "accent"), link(hostOf(contact.github), contact.github)],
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
