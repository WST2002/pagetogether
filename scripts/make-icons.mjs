// Draws the app icons in a real Chrome and saves them to public/icons/. Usage: node scripts/make-icons.mjs [cdpPort=9333]
import { mkdirSync, writeFileSync } from "node:fs";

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

const draw = (size) => `(() => {
  const s = ${size}; const c = document.createElement("canvas"); c.width = s; c.height = s; const g = c.getContext("2d");
  g.fillStyle = "#1e2a5a"; g.fillRect(0, 0, s, s);
  const pageW = s * 0.5, pageH = s * 0.62, x = s * 0.25, y = s * 0.17;
  g.fillStyle = "#fbf8f1"; g.beginPath(); g.roundRect(x, y, pageW, pageH, s * 0.04); g.fill();
  g.strokeStyle = "#a9c7e6"; g.lineWidth = s * 0.012;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x + s * 0.05, y + i * pageH / 6); g.lineTo(x + pageW - s * 0.05, y + i * pageH / 6); g.stroke(); }
  g.strokeStyle = "#1f7a46"; g.lineWidth = s * 0.05; g.lineCap = "round"; g.lineJoin = "round";
  g.beginPath(); g.moveTo(x + pageW * 0.25, y + pageH * 0.55); g.lineTo(x + pageW * 0.45, y + pageH * 0.75); g.lineTo(x + pageW * 0.8, y + pageH * 0.3); g.stroke();
  g.fillStyle = "#e8892b"; g.beginPath(); g.arc(s * 0.74, s * 0.76, s * 0.11, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#fbf8f1"; g.font = "bold " + Math.round(s * 0.12) + "px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("अ", s * 0.74, s * 0.765);
  return c.toDataURL("image/png");
})()`;

mkdirSync("public/icons", { recursive: true });
for (const size of [192, 512]) {
  const result = await send("Runtime.evaluate", { expression: draw(size), returnByValue: true }, sessionId);
  writeFileSync(`public/icons/icon-${size}.png`, Buffer.from(result.result.result.value.split(",")[1], "base64"));
  console.log(`saved public/icons/icon-${size}.png`);
}
await send("Target.closeTarget", { targetId });
ws.close();
