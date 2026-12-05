"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.addInitScript(() => {
    window.__performanceAudit = { lcp: null, cls: 0, longTasks: [], eventTiming: [] };
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          window.__performanceAudit.lcp = {
            startTime: Math.round(entry.startTime),
            size: entry.size || null,
            element: entry.element?.tagName || null
          };
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch (_) {}
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__performanceAudit.cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch (_) {}
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          window.__performanceAudit.longTasks.push({
            startTime: Math.round(entry.startTime),
            duration: Math.round(entry.duration)
          });
        }
      }).observe({ type: "longtask", buffered: true });
    } catch (_) {}
    try {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          window.__performanceAudit.eventTiming.push({
            name: entry.name,
            duration: Math.round(entry.duration),
            interactionId: entry.interactionId || 0,
            target: entry.target?.tagName || null
          });
        }
      }).observe({ type: "event", buffered: true, durationThreshold: 16 });
    } catch (_) {}
  });

  const client = await page.context().newCDPSession(page);
  await client.send("Performance.enable");
  await client.send("Network.enable");
  await client.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: 200 * 1024,
    uploadThroughput: 75 * 1024,
    connectionType: "cellular3g"
  });
  await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const response = await page.goto("http://127.0.0.1:4173/?audit=1", {
    waitUntil: "load",
    timeout: 120000
  });
  assert.ok(response && response.ok(), "The page must load successfully under throttling");
  await page.waitForTimeout(2500);

  const firstLesson = page.locator('[data-lesson="0"]');
  assert.equal(await firstLesson.count(), 1, "The first course chapter must be available for the interaction test");
  await firstLesson.click();
  await page.waitForTimeout(150);

  const cdpPerformance = await client.send("Performance.getMetrics");
  const cdpMetricMap = Object.fromEntries(cdpPerformance.metrics.map(metric => [metric.name, metric.value]));
  const metrics = await page.evaluate((cdpMetricMap) => {
    const nav = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");
    return {
      url: location.href,
      viewport: { width: innerWidth, height: innerHeight },
      navigation: nav ? {
        responseStart: Math.round(nav.responseStart),
        domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
        loadEventEnd: Math.round(nav.loadEventEnd),
        transferSize: nav.transferSize,
        encodedBodySize: nav.encodedBodySize,
        decodedBodySize: nav.decodedBodySize
      } : null,
      resourceCount: resources.length,
      resourceTransferBytes: resources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
      lcp: window.__performanceAudit.lcp,
      cls: Number(window.__performanceAudit.cls.toFixed(4)),
      longTasks: window.__performanceAudit.longTasks,
      interactionEventCount: window.__performanceAudit.eventTiming.filter(entry => entry.interactionId > 0).length,
      maxInteractionEventDuration: Math.max(0, ...window.__performanceAudit.eventTiming.filter(entry => entry.interactionId > 0).map(entry => entry.duration)),
      slowestInteractionEvent: window.__performanceAudit.eventTiming
        .filter(entry => entry.interactionId > 0)
        .sort((a, b) => b.duration - a.duration)[0] || null,
      cdp: {
        scriptDurationSeconds: cdpMetricMap.ScriptDuration ?? null,
        taskDurationSeconds: cdpMetricMap.TaskDuration ?? null,
        layoutDurationSeconds: cdpMetricMap.LayoutDuration ?? null,
        recalcStyleDurationSeconds: cdpMetricMap.RecalcStyleDuration ?? null
      },
      documentReadyState: document.readyState
    };
  }, cdpMetricMap);

  await browser.close();
  const html = fs.readFileSync("index.html");
  metrics.documentCompressionEstimate = {
    sourceBytes: html.length,
    gzipBytes: zlib.gzipSync(html, { level: 9 }).length,
    brotliBytes: zlib.brotliCompressSync(html, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 }
    }).length,
    note: "Offline estimates only; these are not measurements of the compression actually served by the hosting provider."
  };
  assert.equal(metrics.documentReadyState, "complete");
  assert.ok(metrics.navigation && metrics.navigation.loadEventEnd > 0,
    "Navigation Timing metrics must be available");
  assert.equal(pageErrors.length, 0, "No uncaught page errors are allowed: " + pageErrors.join(" | "));

  const outputPath = path.join("artifacts", "performance-baseline.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify({
    profile: "390x844, 4x CPU slowdown, 150ms latency, 200KiB/s download",
    note: "Diagnostic baseline only. Event Timing entries are laboratory observations, not field INP. No Core Web Vitals pass/fail threshold is inferred from a single CI run.",
    metrics,
    pageErrors
  }, null, 2) + "\n");

  console.log("Performance diagnostic baseline (throttled mobile):");
  console.log(JSON.stringify(metrics, null, 2));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
