/**
 * Everything the site and the SSH server say about me. Edit here; both pick it up.
 * Plain data, no imports: the SSH server runs this file directly with Node.
 */

/** The address people type: `ssh <SSH_HOST>`. Must be a DNS-only (grey cloud) record. */
export const SSH_HOST = "ssh.didierh.dev";
/** Is the SSH server actually hosted? While false, the site doesn't advertise `ssh` anywhere. */
export const SSH_LIVE = false;
export const SITE_URL = "https://didierh.dev";

export const START_YEAR = 2019;
const YEARS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const yearsBuilding = () => {
  const years = new Date().getFullYear() - START_YEAR;
  return YEARS[years] ?? String(years);
};

export const profile = {
  name: "Didier Hategekimana",
  role: "Senior product engineer",
  location: "Sydney",
  /** Where I am now, and one before it. Shown under the name. */
  now: "Now at Style Arcade · previously Zitcha",
  /** The one line. Front page, `whoami`, page description. */
  intro: "I build products from zero to one, and own every layer: product, design, engineering and AI.",
  about: [
    `${yearsBuilding()} years building for the web. Today I'm a senior product engineer at Style Arcade. Before that I built the frontend of Zitcha's retail media platform, used by Coles, Sports Direct, Village Cinemas and Adore Beauty, and modernised legacy systems for government, banking and education at Clear Dynamics.`,
    "Outside work I build zero to one. Seven products of my own are live, from AI tools to marketplaces to regulated workflows for migration agents, each taken from problem to design to production.",
    "AI is native to how I work. I design with it, build with it, and ship it inside products: model choice, prompting, pipelines, agents, and the interface that makes it trustworthy.",
    "Offline: motorcycles, books, family.",
  ],
};

/** Where I've worked, newest first. From LinkedIn. */
export const experience: { years: string; company: string; role: string; summary?: string }[] = [
  { years: "2026 – now", company: "Style Arcade", role: "Senior product engineer" },
  {
    years: "2024 – 26",
    company: "Zitcha",
    role: "Frontend engineer",
    summary:
      "Retail media platform for Coles, Sports Direct, Village Cinemas and Adore Beauty, across ANZ, Europe, North America and Africa. Campaign management, real-time performance dashboards and omnichannel ad workflows behind millions of ad transactions a day. Part of the team through Zitcha's run to the top 5 of Deloitte's Technology Fast 50 (1,300%+ growth).",
  },
  {
    years: "2022 – 24",
    company: "Clear Dynamics",
    role: "Delivery engineer",
    summary:
      "Replaced legacy systems with modern, accessible frontends for federal government, social services, banking, finance and education. React, Redux, Tailwind, Playwright.",
  },
  { years: "2021 – 24", company: "Freelance", role: "Full-stack developer" },
];

/** How I work. One line each. */
export const approach: [label: string, text: string][] = [
  ["product", "Find the problem worth solving and the smallest thing that proves it."],
  ["design", "Design the interface myself, down to the last state and edge case."],
  ["engineering", "Full-stack TypeScript, from schema and APIs to edge infrastructure."],
  ["ai", "LLMs and agents in production, not demos: prompts, pipelines, guardrails, UX."],
  ["ownership", "Ship, measure, iterate. Launch is the start, not the finish."],
];

export const stack = "TypeScript · React · Astro · Node · Cloudflare Workers, D1, R2, Queues, Workers AI · Stripe";

/** Live products. The tagline says what it is and what was hard about it. */
export const projects: { name: string; url: string; tagline: string }[] = [
  {
    name: "Thousandfold",
    url: "https://thousandfold.app",
    tagline: "Couples compatibility test that simulates 1,000 relationships per pairing. Custom simulation engine, paid reports.",
  },
  {
    name: "Thumbsmith",
    url: "https://thumbsmith.app",
    tagline: "AI YouTube thumbnail generator. Image models, a layered canvas editor, readability scoring, billing.",
  },
  {
    name: "UVisa",
    url: "https://uvisa.app",
    tagline: "Two-sided platform for visa applicants and registered migration agents, with tamper-evident document records.",
  },
  {
    name: "Five Minute Ads",
    url: "https://fiveminuteads.com",
    tagline: "Launch Meta ads without the ads manager. Ads API integration on queues and scheduled jobs.",
  },
  {
    name: "Quokka PDF",
    url: "https://quokkapdf.com",
    tagline: "Edit PDF text in the browser. MuPDF compiled to WebAssembly; no server, nothing uploaded.",
  },
  {
    name: "Arvopal",
    url: "https://arvopal.com",
    tagline: "Marketplace for verified local companions, with identity checks and payments built in.",
  },
  {
    name: "Citizenship Test",
    url: "https://citizenshiptestpractice.com",
    tagline: "Australian citizenship test prep, on the web and Android.",
  },
];

export const contact = {
  email: "sturdy-equal-booth@duck.com",
  linkedin: "https://www.linkedin.com/in/didier-h-66953a211/",
  github: "https://github.com/Didier187",
};
