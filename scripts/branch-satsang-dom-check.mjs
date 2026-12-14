// Ad-hoc DOM smoke test for public/branch-satsang.html (not part of node --test
// suite because it needs jsdom). Run with: node /tmp/bs-dom-test.mjs
import fs from "fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync("/Users/nitpreetsingh/Desktop/SNM_feedback/public/branch-satsang.html", "utf8");
const zones = fs.readFileSync("/Users/nitpreetsingh/Desktop/SNM_feedback/public/zones-data.js", "utf8");

const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/branch-satsang" });
const { window } = dom;

// Provide zone data the way the external <script src="/zones-data.js"> would.
window.eval(zones);

// Execute the page's inline script (the last <script> block).
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (blocks.length !== 1) throw new Error(`expected 1 inline script, found ${blocks.length}`);
window.eval(blocks[0][1]);

const doc = window.document;
const chips = doc.querySelectorAll(".day-chip");
console.log("day chips:", chips.length);
if (chips.length !== 7) throw new Error("expected 7 day chips");
if (chips[0].textContent !== "Monday") throw new Error("expected Monday first");

// Click Monday -> panel opens with one satsang card.
chips[0].click();
const panels = doc.querySelectorAll(".day-panel");
console.log("panels after click:", panels.length, "open:", doc.querySelectorAll(".day-panel.open").length);
if (doc.querySelectorAll(".day-panel.open").length !== 1) throw new Error("panel did not open");
const cards = doc.querySelectorAll(".day-panel.open .satsang-card");
console.log("satsang cards:", cards.length);
if (cards.length !== 1) throw new Error("expected 1 default satsang card");

// Add another card, remove it again.
doc.querySelector(".day-panel.open .add-btn").click();
console.log("after add:", doc.querySelectorAll(".day-panel.open .satsang-card").length);
if (doc.querySelectorAll(".day-panel.open .satsang-card").length !== 2) throw new Error("add failed");
doc.querySelectorAll(".day-panel.open .satsang-card .remove-btn")[1].click();
if (doc.querySelectorAll(".day-panel.open .satsang-card").length !== 1) throw new Error("remove failed");

// Session auto-fill from start time.
const start = doc.querySelector('.day-panel.open [data-f="startTime"]');
const session = doc.querySelector('.day-panel.open [data-f="session"]');
start.value = "18:30";
start.dispatchEvent(new window.Event("change", { bubbles: true }));
console.log("session auto:", session.value);
if (session.value !== "evening") throw new Error("session auto-fill failed");

console.log("DOM smoke test OK");
