# didierh.dev

Personal site, built with Astro and deployed as static assets on Cloudflare. One page, a terminal. The same terminal can also be served over SSH (`ssh/`), but that server is **not hosted yet**, so the site doesn't mention it (see [SSH server](#ssh-server)).

## Where things live

| Path | What |
| --- | --- |
| `src/terminal/profile.ts` | **All the copy**: intro, about, experience, products, approach, contact. Edit here; the site and SSH both update. |
| `src/terminal/commands.ts` | Terminal commands, shared by the web page and the SSH server |
| `src/pages/index.astro` | The one page: the terminal over the background |
| `src/scripts/backdrop.ts` | The animated node-field background (ported from Thousandfold) |
| `ssh/` | The SSH server (Node + `ssh2`), Dockerised |

The theme follows the visitor's system light/dark setting.

## Website (Cloudflare Workers static assets)

```sh
npm install
npm run dev       # http://localhost:4321
npm run check     # astro check
npm run preview   # build + serve with wrangler, exactly as Cloudflare will
npm run deploy    # build + wrangler deploy
```

`wrangler.jsonc` attaches the Worker to `didierh.dev` as a custom domain. `www.didierh.dev` is a
proxied placeholder record plus a zone redirect rule (`https://www.*` → `https://${1}`, 301), and
**Always Use HTTPS** is on, so every address ends at `https://didierh.dev`. For analytics, turn on
Cloudflare Web Analytics for the site in the dashboard.

## SSH server

**Status: not hosted.** `SSH_LIVE` in `src/terminal/profile.ts` is `false`, which hides the `ssh`
command, the hint under the terminal and the SSH line in the meta description. Once the server
below is running and the DNS record exists, set it to `true` and redeploy the site. Visitors then use:

```sh
ssh ssh.didierh.dev
ssh ssh.didierh.dev products   # run one command and leave
```

Cloudflare can't host this on Workers Paid: Containers have no public TCP port, and Spectrum
(which forwards SSH) needs a Pro zone plan and still needs a server behind it. Cloudflare's proxy only carries HTTP, so SSH runs as a small separate service on any host that
gives you a public IP and port 22 (a $4–6/month VPS such as Hetzner or DigitalOcean, Fly.io with
a dedicated IPv4, etc.).

```sh
# local
cd ssh && npm install && npm start      # listens on :2222
ssh -p 2222 localhost

# production (build from the repo root, since the server imports src/terminal)
docker build -f ssh/Dockerfile -t didier-ssh .
docker run -d --name didier-ssh -p 22:2222 -v didier-ssh-data:/data --restart unless-stopped didier-ssh
```

On a VPS, move the machine's own sshd to another port (e.g. 2200) first, so port 22 is free.

DNS in Cloudflare: an `A` record `ssh` → the server's IP, **proxy off (grey cloud)**. The host key
is generated on first start and kept in the `/data` volume; keep that volume, or returning
visitors get a "host key changed" warning.

The server never spawns a shell. Every auth method is accepted (it's public by design), and a
session can only run the commands in `src/terminal/commands.ts`. Connections are capped (200 total,
5 per IP), idle sessions close after 10 minutes and all sessions after 30.
