/**
 * SSH front door: `ssh ssh.didierh.dev` drops visitors into the same terminal as the website's
 * front page (commands live in ../src/terminal/commands.ts).
 *
 * There is no real shell here. Anyone may connect (every auth method is accepted), and the only
 * thing a session can do is run the commands in commands.ts. Input is read character by
 * character into a bounded buffer; connections are capped overall and per address, and idle or
 * long sessions are closed.
 *
 * Run: node server.ts   (Node ≥ 22.18 runs the TypeScript directly)
 * Env: PORT (default 2222), HOST_KEY_PATH (default ./host_key, generated on first run)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { resolve } from "node:path";
import { StringDecoder } from "node:string_decoder";
import ssh2 from "ssh2";
import type { Connection, ServerChannel } from "ssh2";
import { PROMPT_HOST, PROMPT_USER, complete, run, welcome, type Line, type Tone } from "../src/terminal/commands.ts";

const PORT = Number(process.env.PORT ?? 2222);
const HOST_KEY_PATH = resolve(process.env.HOST_KEY_PATH ?? "host_key");
const MAX_CONNECTIONS = 200;
const MAX_PER_ADDRESS = 5;
const MAX_LINE = 200;
const MAX_HISTORY = 50;
const IDLE_MS = 10 * 60_000;
const MAX_SESSION_MS = 30 * 60_000;

// ─── Host key ─────────────────────────────────────────────────
// Keep this file between deploys (a volume), or every visitor gets a "host key changed" warning.
function loadHostKey(): Buffer {
  if (existsSync(HOST_KEY_PATH)) return readFileSync(HOST_KEY_PATH);
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 3072,
    privateKeyEncoding: { type: "pkcs1", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  writeFileSync(HOST_KEY_PATH, privateKey, { mode: 0o600 });
  console.log(`generated host key at ${HOST_KEY_PATH}`);
  return Buffer.from(privateKey);
}

// ─── Rendering ────────────────────────────────────────────────
// 256-colour codes rather than truecolour: macOS Terminal and older terminals mangle truecolour.
const ESC = "\x1b[";
const TONES: Record<Tone, string> = {
  accent: `${ESC}38;5;123m`,
  accent2: `${ESC}38;5;147m`,
  muted: `${ESC}38;5;245m`,
  bold: `${ESC}1;97m`,
  link: `${ESC}4;38;5;123m`,
  cmd: `${ESC}38;5;221m`,
  warn: `${ESC}38;5;210m`,
};
const RESET = `${ESC}0m`;

function render(line: Line, colour: boolean): string {
  return line
    .map((span) => {
      if (!colour || !span.tone) return span.text;
      const text = TONES[span.tone] + span.text + RESET;
      // OSC 8 makes links clickable in terminals that support it; others ignore it.
      return span.href ? `\x1b]8;;${span.href}\x1b\\${text}\x1b]8;;\x1b\\` : text;
    })
    .join("");
}

const promptText = (colour: boolean) =>
  colour ? `${TONES.muted}${PROMPT_USER}@${RESET}${TONES.accent2}${PROMPT_HOST}${RESET}${TONES.muted}:~$${RESET} ` : `${PROMPT_USER}@${PROMPT_HOST}:~$ `;

// ─── Interactive session ──────────────────────────────────────
function interactive(stream: ServerChannel, colour: boolean, onActivity: () => void): void {
  const write = (text: string) => {
    if (stream.writable) stream.write(text);
  };
  const writeLines = (lines: Line[]) => {
    for (const line of lines) write(`${render(line, colour)}\r\n`);
  };
  const prompt = promptText(colour);

  let buffer = "";
  let history: string[] = [];
  let cursor = 0;
  let escape = ""; // pending escape sequence, possibly split across packets
  let lastWasCR = false;
  const decoder = new StringDecoder("utf8");

  const redraw = () => write(`\r${ESC}2K${prompt}${buffer}`);

  writeLines(welcome("ssh"));
  write(prompt);

  const submit = () => {
    write("\r\n");
    const command = buffer;
    buffer = "";
    if (command.trim()) {
      history = [...history.filter((entry) => entry !== command), command].slice(-MAX_HISTORY);
    }
    cursor = history.length;
    const result = run(command, "ssh");
    if (result.clear) write(`${ESC}2J${ESC}H`);
    writeLines(result.lines);
    if (result.exit) {
      stream.exit(0);
      stream.end();
      return;
    }
    write(prompt);
  };

  stream.on("data", (chunk: Buffer) => {
    onActivity();
    for (const char of decoder.write(chunk)) {
      // Escape sequences: only ↑ / ↓ (history) are used; everything else is swallowed.
      if (escape) {
        escape += char;
        if (escape.length === 2 && char !== "[" && char !== "O") escape = "";
        else if (escape.length > 2 && /[A-Za-z~]/.test(char)) {
          const key = escape.at(-1);
          escape = "";
          if (key === "A" && history.length > 0) {
            cursor = Math.max(0, cursor - 1);
            buffer = history[cursor] ?? "";
            redraw();
          } else if (key === "B") {
            cursor = Math.min(history.length, cursor + 1);
            buffer = history[cursor] ?? "";
            redraw();
          }
        } else if (escape.length > 8) escape = "";
        continue;
      }

      if (char === "\n" && lastWasCR) {
        lastWasCR = false;
        continue;
      }
      lastWasCR = char === "\r";

      switch (char) {
        case "\x1b":
          escape = char;
          break;
        case "\r":
        case "\n":
          submit();
          if (!stream.writable) return;
          break;
        case "\x7f":
        case "\b":
          if (buffer) {
            buffer = [...buffer].slice(0, -1).join("");
            write("\b \b");
          }
          break;
        case "\x03": // Ctrl+C
          buffer = "";
          write(`^C\r\n${prompt}`);
          break;
        case "\x04": // Ctrl+D
          if (!buffer) {
            buffer = "exit";
            submit();
            return;
          }
          break;
        case "\x0c": // Ctrl+L
          write(`${ESC}2J${ESC}H`);
          redraw();
          break;
        case "\x15": // Ctrl+U
          buffer = "";
          redraw();
          break;
        case "\t": {
          const matches = complete(buffer.trim(), "ssh");
          if (matches.length === 1) {
            buffer = `${matches[0]} `;
            redraw();
          } else if (matches.length > 1) {
            write(`\r\n${render([{ text: matches.join("   "), tone: "muted" }], colour)}\r\n`);
            redraw();
          }
          break;
        }
        default:
          if (char >= " " && buffer.length < MAX_LINE) {
            buffer += char;
            write(char);
          }
      }
    }
  });
}

// ─── Server ───────────────────────────────────────────────────
const perAddress = new Map<string, number>();
let open = 0;

const server = new ssh2.Server(
  {
    hostKeys: [loadHostKey()],
    ident: "didierh.dev",
  },
  (client: Connection, info) => {
    const address = info.ip;
    const count = perAddress.get(address) ?? 0;
    if (open >= MAX_CONNECTIONS || count >= MAX_PER_ADDRESS) {
      client.end();
      return;
    }
    open++;
    perAddress.set(address, count + 1);

    let idle: NodeJS.Timeout | undefined;
    const touch = () => {
      clearTimeout(idle);
      idle = setTimeout(() => client.end(), IDLE_MS);
    };
    touch();
    const lifetime = setTimeout(() => client.end(), MAX_SESSION_MS);

    client.on("error", () => {});
    client.on("close", () => {
      clearTimeout(idle);
      clearTimeout(lifetime);
      open--;
      const remaining = (perAddress.get(address) ?? 1) - 1;
      if (remaining > 0) perAddress.set(address, remaining);
      else perAddress.delete(address);
    });

    // Public by design: every authentication method succeeds.
    client.on("authentication", (context) => context.accept());

    client.on("ready", () => {
      client.on("session", (acceptSession) => {
        const session = acceptSession();
        let pty = false;
        let colour = true;

        session.on("pty", (accept, _reject, details) => {
          pty = true;
          colour = details.term !== "dumb";
          accept?.();
        });
        session.on("window-change", (accept) => accept?.());
        session.on("env", (accept) => accept?.());

        session.on("shell", (accept) => {
          const stream = accept();
          stream.on("error", () => {});
          interactive(stream, colour && pty, touch);
        });

        // `ssh ssh.didierh.dev experience`: run one command and leave.
        session.on("exec", (accept, _reject, details) => {
          const stream = accept();
          stream.on("error", () => {});
          const eol = pty ? "\r\n" : "\n";
          const result = run(details.command.slice(0, MAX_LINE), "ssh");
          for (const line of result.lines) stream.write(render(line, colour && pty) + eol);
          stream.exit(0);
          stream.end();
        });
      });
    });
  },
);

server.on("error", (error: Error) => console.error("server error:", error.message));
server.listen(PORT, "0.0.0.0", () => console.log(`ssh terminal listening on :${PORT}`));

const shutdown = () => server.close(() => process.exit(0));
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
