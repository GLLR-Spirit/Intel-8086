"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const markup = html.split(/<script\b/i)[0];

assert.match(markup, /<!doctype html>/i, "HTML5 doctype is required");
assert.match(markup, /<html[^>]+lang=["']fr["']/i, "Document language must be declared as French");

assert.match(markup, /<title>Intel 8086 Lab/i, "A descriptive page title is required");
assert.match(markup, /<link[^>]+rel=["\']icon["\'][^>]+type=["\']image\/svg\+xml["\'][^>]+href=["\']data:image\/svg\+xml,/i,
  "A self-contained SVG favicon is required for the standalone site");
assert.match(markup, /<meta name=["']description["'] content=["'][^"']{70,180}["']/i,
  "A concise search description between 70 and 180 characters is required");
assert.match(markup, /property=["']og:title["']/i, "Open Graph title metadata is required");
assert.match(markup, /property=["']og:description["']/i, "Open Graph description metadata is required");
assert.match(markup, /name=["']twitter:card["']/i, "Social card metadata is required");assert.match(markup, /name=["']viewport["']/i, "Responsive viewport metadata is required");
assert.match(markup, /<main\b/i, "A main landmark is required");
assert.match(markup, /<nav\b[^>]*aria-label=/i, "Primary navigation must have an accessible name");
assert.match(markup, /<footer\b/i, "Footer landmark is required");
assert.match(markup, /<section[^>]*class=["']hero["'][^>]*aria-label=/i,
  "The introductory hero content must have a named region landmark");
assert.match(markup, /<section[^>]*class=["']mode["'][^>]*aria-label=/i,
  "The learning-mode selector must have a named region landmark");
assert.match(markup, /class=["']table-wrap["'][^>]*role=["']region["'][^>]*aria-label=[^>]*tabindex=["']0["']/i,
  "The scrollable ASCII table must be keyboard reachable and named");
assert.match(html, /<h3>Réponse argumentée<\\/h3>/,
  "Dynamically generated exercise reasoning must follow the heading hierarchy");
assert.match(markup, /class=["']skip-link["'] href=["']#main-content["']/, "Keyboard skip navigation is required");
assert.match(markup, /<main[^>]*id=["']main-content["'][^>]*tabindex=["']-1["']/, "Skip navigation target must be programmatically focusable");
assert.match(markup, /:focus-visible/, "Keyboard focus indicators are required");
assert.match(markup, /textarea#code:focus-visible/, "The code editor must retain a visible keyboard focus indicator");
const css = (markup.match(/<style>([\s\S]*?)<\/style>/i) || [])[1] || "";

function relativeLuminance(hex) {
  const channels = hex.replace(/^#/, "").match(/../g).map(value => parseInt(value, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrastRatio(foreground, background) {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const gutterRule = (css.match(/\.editor-gutter\s*\{([^}]+)\}/) || [])[1] || "";
const gutterForeground = (gutterRule.match(/color:\s*(#[0-9a-f]{6})/i) || [])[1];
const gutterBackground = (gutterRule.match(/background:\s*(#[0-9a-f]{6})/i) || [])[1];
assert.ok(gutterForeground && gutterBackground, "Editor line numbers must have explicit foreground and background colors");
assert.ok(contrastRatio(gutterForeground, gutterBackground) >= 4.5,
  "Editor line numbers must meet WCAG AA contrast for normal-sized text");

const ids = [...markup.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
assert.deepEqual([...new Set(duplicates)], [], "Static HTML IDs must be unique");

const labels = [...markup.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/gi)].map(match => match[0]);
const controls = [...markup.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)];
const unlabeled = [];
for (const match of controls) {
  const attrs = match[2];
  const id = (attrs.match(/\bid=["']([^"']+)["']/i) || [])[1];
  if (!id) { unlabeled.push(match[0]); continue; }
  const hasAriaName = /\baria-label=|\baria-labelledby=/i.test(attrs);
  const hasLabel = labels.some(label =>
    label.includes('for="' + id + '"') || label.includes("for='" + id + "'") ||
    label.includes('id="' + id + '"') || label.includes("id='" + id + "'")
  );
  if (!hasAriaName && !hasLabel) unlabeled.push(id);
}
assert.deepEqual(unlabeled, [], "Every static form control must have an accessible label");

const views = [...markup.matchAll(/data-view=["']([^"']+)["']/g)].map(match => match[1]);
for (const view of views) {
  assert.ok(markup.includes('id="view-' + view + '"') || markup.includes("id='view-" + view + "'"), "Navigation target is missing: " + view);
}
assert.equal(new Set(views).size, views.length, "Navigation view identifiers must be unique");
assert.match(markup, /aria-current=["']page["']/, "Initial navigation state must be exposed to assistive technology");
assert.match(markup, /prefers-reduced-motion\s*:\s*reduce/i, "Reduced-motion preference must be respected");
assert.match(markup, /@media\s*\(max-width:\s*900px\)/i, "Tablet layout breakpoint is required");
assert.match(markup, /@media\s*\(max-width:\s*600px\)/i, "Mobile layout breakpoint is required");

const unsafeLinks = [...markup.matchAll(/<a\b([^>]*)>/gi)].filter(match =>
  /target=["']_blank["']/i.test(match[1]) && !/rel=["'][^"']*noopener/i.test(match[1])
);
assert.equal(unsafeLinks.length, 0, "External tabs must use rel=noopener");


const cssVariables = new Set([...css.matchAll(/--([\w-]+)\s*:/g)].map(match => match[1]));
const undefinedCssVariables = [...new Set([...css.matchAll(/var\(--([\w-]+)/g)]
  .map(match => match[1]).filter(name => !cssVariables.has(name)))];
assert.deepEqual(undefinedCssVariables, [], "Every referenced CSS custom property must be defined");

const allButtons = [...html.matchAll(/<button\b([^>]*)>/gi)];
const buttonsWithoutType = allButtons.filter(match => !/\btype\s*=\s*(?:["'](?:button|submit|reset)["']|(?:button|submit|reset)(?=\s|$))/i.test(match[1]));
assert.deepEqual(buttonsWithoutType.map(match => match[0]), [],
  "Every static and generated button must declare an explicit type");

console.log("Site structure/accessibility: PASS — unique IDs, labeled controls, landmarks, navigation, responsive and reduced-motion rules, defined CSS tokens and explicit button types.");
