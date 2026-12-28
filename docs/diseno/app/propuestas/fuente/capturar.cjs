// Captura las propuestas: node capturar.cjs [carpeta] [ancho] [letra] [escala] [solo]
// [solo] es una expresión sobre el nombre del archivo: "^2" captura 20 a 26.
// Si el contenido no cabe en 844 de alto, guarda además la pantalla entera en «…-entera.png».
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const [out = path.join(__dirname, "../pantallas"), width = "390", font = "16", scale = "2", only = ""] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ args: [`--blink-settings=defaultFontSize=${font}`] });
  const page = await browser.newPage({ viewport: { width: +width, height: 844 }, deviceScaleFactor: +scale });
  fs.mkdirSync(out, { recursive: true });
  for (const file of fs.readdirSync(__dirname).filter((f) => f.endsWith(".html") && !f.startsWith("conjunto") && new RegExp(only).test(f)).sort()) {
    const name = path.join(out, file.replace(".html", ""));
    await page.setViewportSize({ width: +width, height: 844 });
    await page.goto(pathToFileURL(path.join(__dirname, file)).href);
    await page.evaluate(() => document.fonts.ready);
    const report = await page.evaluate(() => {
      const wide = [...document.querySelectorAll(".app *")].filter((e) => !e.closest("svg") && e.getBoundingClientRect().right > innerWidth + 0.5);
      const cut = [...document.querySelectorAll(".app *")].filter((e) => !e.closest("svg") && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.matches(".zona,.franja,.foto"));
      const small = [...document.querySelectorAll("a,button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width < 48 || r.height < 48; });
      const id = (l) => l.map((e) => `${e.tagName}.${e.className}:${e.textContent.trim().slice(0, 24)}`);
      return { height: document.documentElement.scrollHeight, fonts: [...document.fonts].map((f) => f.status).join(), wide: id(wide), cut: id(cut), small: id(small) };
    });
    console.log(file, JSON.stringify(report));
    await page.screenshot({ path: `${name}.png` });
    if (report.height > 844) {
      await page.setViewportSize({ width: +width, height: report.height });
      await page.screenshot({ path: `${name}-entera.png` });
    }
  }
  await browser.close();
})();
