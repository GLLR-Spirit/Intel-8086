"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const axe = require("axe-core");

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("http://127.0.0.1:4173/?audit=1", { waitUntil: "networkidle" });
  await page.addScriptTag({ content: axe.source });

  const views = ["learn", "editor", "instructions", "exercises", "projects", "tools"];
  const scans = [];
  for (const view of views) {
    await page.locator('[data-view="' + view + '"]').click();
    await page.waitForTimeout(150);
    const result = await page.evaluate(async () => {
      return await axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]
        }
      });
    });
    scans.push({
      view,
      passes: result.passes.length,
      incomplete: result.incomplete.map(item => ({
        id: item.id,
        impact: item.impact,
        description: item.description,
        nodes: (item.nodes || []).map(node => ({ target: node.target, summary: node.failureSummary }))
      })),
      violations: result.violations.map(item => ({
        id: item.id,
        impact: item.impact,
        help: item.help,
        helpUrl: item.helpUrl,
        nodes: item.nodes.map(node => ({
          target: node.target,
          summary: node.failureSummary
        }))
      }))
    });
  }

  const summary = {
    standard: "axe-core WCAG 2.0/2.1 A/AA + best-practice",
    views,
    violationCount: scans.reduce((sum, scan) => sum + scan.violations.length, 0),
    affectedNodeCount: scans.reduce((sum, scan) =>
      sum + scan.violations.reduce((n, violation) => n + violation.nodes.length, 0), 0),
    pageErrors,
    scans
  };

  fs.mkdirSync("artifacts", { recursive: true });
  fs.writeFileSync(path.join("artifacts", "accessibility-axe-audit.json"),
    JSON.stringify(summary, null, 2) + "\n");
  console.log("Automated accessibility diagnostic:");
  console.log(JSON.stringify({
    violationCount: summary.violationCount,
    affectedNodeCount: summary.affectedNodeCount,
    byView: scans.map(scan => ({
      view: scan.view,
      violations: scan.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.length })),
      incomplete: scan.incomplete.map(item => ({
        id: item.id,
        impact: item.impact,
        nodes: (item.nodes || []).map(node => ({ target: node.target, summary: node.failureSummary }))
      }))
    })),
    pageErrors
  }, null, 2));

  assert.equal(pageErrors.length, 0, "No uncaught page errors are allowed: " + pageErrors.join(" | "));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
