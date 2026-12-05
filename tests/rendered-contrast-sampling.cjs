"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { chromium } = require("playwright");

function decodePng(buffer) {
  assert.equal(buffer.toString("hex", 0, 8), "89504e470d0a1a0a", "Expected a PNG screenshot");
  let offset = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const compressed = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") compressed.push(data);
    else if (type === "IEND") break;
    offset += length + 12;
  }
  assert.equal(bitDepth, 8, "Only 8-bit PNG screenshots are supported");
  assert.ok(colorType === 6 || colorType === 2, "Only RGB/RGBA PNG screenshots are supported");
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(compressed));
  const pixels = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const value = raw[src + x];
      const left = x >= channels ? pixels[dst + x - channels] : 0;
      const up = y > 0 ? pixels[dst - stride + x] : 0;
      const upperLeft = y > 0 && x >= channels ? pixels[dst - stride + x - channels] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = Math.floor((left + up) / 2);
      else if (filter === 4) predictor = paeth(left, up, upperLeft);
      else assert.equal(filter, 0, "Unsupported PNG filter");
      pixels[dst + x] = (value + predictor) & 255;
    }
  }
  return {
    width, height, channels, pixels,
    sample(x, y) {
      x = Math.max(0, Math.min(width - 1, Math.round(x)));
      y = Math.max(0, Math.min(height - 1, Math.round(y)));
      const i = (y * width + x) * channels;
      return [pixels[i], pixels[i + 1], pixels[i + 2]];
    }
  };
}

function luminance(rgb) {
  const linear = rgb.map(v => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrast(foreground, background, alpha = 1) {
  const composited = foreground.map((channel, index) => channel * alpha + background[index] * (1 - alpha));
  const l1 = luminance(composited), l2 = luminance(background);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    await page.goto("http://127.0.0.1:4173/?audit=1", { waitUntil: "networkidle" });
    const views = ["learn", "editor", "instructions", "exercises", "projects", "tools"];
    const scans = [];
    for (const view of views) {
      await page.locator('[data-view="' + view + '"]').click();
      await page.waitForTimeout(150);
      const candidates = await page.evaluate(() => {
        const result = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const seen = new Set();
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (!node.nodeValue.trim() || !node.parentElement) continue;
          const el = node.parentElement;
          if (seen.has(el)) continue;
          seen.add(el);
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height || style.display === "none" || style.visibility === "hidden") continue;
          const colorMatch = style.color.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)%?)?\s*\)$/i);
          if (!colorMatch) continue;
          const color = colorMatch.slice(1, 4).map(Number);
          const colorAlpha = colorMatch[4] === undefined ? 1 : Number(colorMatch[4]) / (style.color.includes("%") ? 100 : 1);
          if (Number(style.opacity) < 0.1) continue;
          let opacity = 1, parent = el;
          while (parent && parent !== document.documentElement) {
            opacity *= Number(getComputedStyle(parent).opacity || 1);
            parent = parent.parentElement;
          }
          if (opacity < 0.1) continue;
          const fontSize = parseFloat(style.fontSize) || 16;
          const large = fontSize >= 24 || (fontSize >= 18.66 && (style.fontWeight === "bold" || Number(style.fontWeight) >= 700));
          result.push({
            tag: el.tagName.toLowerCase(),
            disabled: Boolean(el.disabled),
            text: node.nodeValue.trim().replace(/\s+/g, " ").slice(0, 100),
            color,
            effectiveAlpha: colorAlpha * opacity,
            large,
            fontSize,
            fontWeight: style.fontWeight,
            rect: { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height }
          });
        }
        return result;
      });
      await page.addStyleTag({ content: "*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}" });
      const png = decodePng(await page.screenshot({ fullPage: true, animations: "disabled" }));
      await page.evaluate(() => document.querySelectorAll("style").forEach(el => {
        if (el.textContent.includes("-webkit-text-fill-color:transparent")) el.remove();
      }));
      const checked = [];
      for (const item of candidates) {
        const { x, y, width, height } = item.rect;
        // Ignore off-canvas/hidden content instead of clamping it to an unrelated edge pixel.
        if (x + width <= 0 || y + height <= 0 || x >= png.width || y >= png.height) continue;
        // Sample the interior cross, not rounded corners (which may be outside a button's fill).
        const points = [
          [x + width * 0.5, y + height * 0.5],
          [x + width * 0.25, y + height * 0.5],
          [x + width * 0.75, y + height * 0.5],
          [x + width * 0.5, y + height * 0.25],
          [x + width * 0.5, y + height * 0.75]
        ].filter(([px, py]) => px >= 0 && py >= 0 && px < png.width && py < png.height);
        if (!points.length) continue;
        const ratios = points.map(([px, py]) => contrast(item.color, png.sample(px, py), item.effectiveAlpha));
        const minimum = Math.min(...ratios);
        const threshold = item.large ? 3 : 4.5;
        const disabledControl = item.disabled && ["button", "input", "select", "textarea"].includes(item.tag);
        checked.push({ ...item, minSampledContrast: Number(minimum.toFixed(2)), threshold, sampleCount: ratios.length, excludedDisabledControl: disabledControl, belowThreshold: !disabledControl && minimum < threshold });
      }
      scans.push({
        view,
        textNodesSampled: checked.length,
        belowThresholdCount: checked.filter(x => x.belowThreshold).length,
        excludedDisabledControlCount: checked.filter(x => x.excludedDisabledControl).length,
        belowThreshold: checked.filter(x => x.belowThreshold).slice(0, 250),
        lowest: checked.slice().sort((a, b) => a.minSampledContrast - b.minSampledContrast).slice(0, 20)
      });
    }
    const summary = {
      method: "Diagnostic pixel sampling: text is made transparent while preserving layout/backgrounds; five interior cross pixels are sampled from a full-page Chromium screenshot for each visible text node; off-canvas elements are excluded, rounded corners are avoided, and disabled form controls are excluded from AA text contrast thresholds because inactive controls are exempt. Foreground alpha and cumulative ancestor opacity are composited against each sampled background. It is not a WCAG conformance test and can miss gradients or overlays within glyph regions.",
      views,
      sampledNodeCount: scans.reduce((n, s) => n + s.textNodesSampled, 0),
      excludedDisabledControlCount: scans.reduce((n, s) => n + s.excludedDisabledControlCount, 0),
      belowThresholdCount: scans.reduce((n, s) => n + s.belowThresholdCount, 0),
      scans
    };
    fs.mkdirSync("artifacts", { recursive: true });
    fs.writeFileSync(path.join("artifacts", "rendered-contrast-sampling.json"), JSON.stringify(summary, null, 2) + "\n");
    console.log(JSON.stringify({
      sampledNodeCount: summary.sampledNodeCount,
      belowThresholdCount: summary.belowThresholdCount,
      excludedDisabledControlCount: summary.excludedDisabledControlCount,
      byView: scans.map(s => ({ view: s.view, sampled: s.textNodesSampled, belowThreshold: s.belowThresholdCount, lowest: s.lowest.slice(0, 5) }))
    }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
