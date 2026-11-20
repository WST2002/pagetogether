// Draws the three demo notebook pages in a real Chrome (canvas + handwriting fonts) and saves them
// to public/demo/. Usage: node scripts/make-samples.mjs [cdpPort=9333]
import { writeFileSync, mkdirSync } from "node:fs";

const port = process.argv[2] ?? "9333";
const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
let id = 0;
const pending = {};
const send = (method, params = {}, sessionId) =>
  new Promise((resolve) => {
    const i = ++id;
    pending[i] = resolve;
    ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  });
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending[message.id]) pending[message.id](message);
};
await new Promise((resolve) => (ws.onopen = resolve));
const { targetId } = (await send("Target.createTarget", { url: "about:blank", background: true })).result;
const { sessionId } = (await send("Target.attachToTarget", { targetId, flatten: true })).result;

const PAGES = {
  "maths-fractions": {
    header: "Date: 19/11/2026        Maths - Fractions",
    lines: ["Q1) 12 + 7 = 19", "Q2) 15 - 8 = 6", "Q3) 1/2 of 8 = 4", "Q4) 3/4 of 12 = 8", "Q5) 3 x 4 = 12"],
    marks: ["✓", "✗", "✓", "", "✓"],
    note: "Revise fractions. Parents please check Q4.",
  },
  "english-words": {
    header: "Date: 19/11/2026        English - Opposites",
    lines: ["1. hot - cold", "2. big - small", "3. happy - sad", "4. up - dawn", "5. day - night"],
    marks: ["✓", "✓", "✓", "", ""],
    note: "Check spellings. Learn 10 opposites for test.",
  },
  "hindi-matra": {
    header: "दिनांक: 19/11/2026        हिंदी - मात्रा",
    lines: ["1. क + ा = का", "2. म + ि = मि", "3. ग + ी = गी", "4. र + ु = री", "5. स + े = से"],
    marks: ["✓", "✓", "✓", "✗", ""],
    note: "मात्रा का अभ्यास करें। गृहकार्य शुक्रवार तक।",
  },
};

const draw = (page) => `(() => {
  const page = ${JSON.stringify(page)};
  const c = document.createElement("canvas"); c.width = 1200; c.height = 1500;
  const g = c.getContext("2d");
  g.fillStyle = "#fbf8ee"; g.fillRect(0, 0, c.width, c.height);
  g.save(); g.translate(600, 750); g.rotate(-0.012); g.translate(-600, -750);
  g.strokeStyle = "#a9c7e6"; g.lineWidth = 2;
  for (let y = 150; y < 1460; y += 70) { g.beginPath(); g.moveTo(0, y); g.lineTo(1200, y); g.stroke(); }
  g.strokeStyle = "#e7a0a0"; g.beginPath(); g.moveTo(110, 0); g.lineTo(110, 1500); g.stroke();
  const hand = '"Segoe Print", "Comic Sans MS", "Nirmala UI", cursive';
  g.fillStyle = "#1c2f73"; g.font = "36px " + hand; g.fillText(page.header, 130, 135);
  page.lines.forEach((line, i) => { g.font = "44px " + hand; g.fillText(line, 140, 275 + i * 140); });
  g.fillStyle = "#c81e1e"; g.font = "54px " + hand;
  page.marks.forEach((mark, i) => { if (mark) g.fillText(mark, 900, 275 + i * 140); });
  g.font = "40px " + hand; g.fillText(page.note, 140, 1080);
  g.strokeStyle = "#c81e1e"; g.lineWidth = 3; g.beginPath(); g.moveTo(140, 1100); g.lineTo(1000, 1096); g.stroke();
  g.restore();
  return c.toDataURL("image/jpeg", 0.88);
})()`;

mkdirSync("public/demo", { recursive: true });
for (const [name, page] of Object.entries(PAGES)) {
  const result = await send("Runtime.evaluate", { expression: draw(page), returnByValue: true }, sessionId);
  const dataUrl = result.result.result.value;
  writeFileSync(`public/demo/${name}.jpg`, Buffer.from(dataUrl.split(",")[1], "base64"));
  console.log(`saved public/demo/${name}.jpg`);
}
await send("Target.closeTarget", { targetId });
ws.close();
