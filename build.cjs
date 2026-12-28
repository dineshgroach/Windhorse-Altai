const fs = require("fs"),
  es = require("esbuild");
const read = (f) => fs.readFileSync(f, "utf8"),
  data = (f, t) =>
    "data:" + t + ";base64," + fs.readFileSync(f).toString("base64");
const font = (f, w) =>
  data(
    "node_modules/@fontsource/" +
      f +
      "/files/" +
      f +
      "-latin-" +
      w +
      "-normal.woff2",
    "font/woff2",
  );
let css = read("src/style.css")
  .replace("__CINZEL__", font("cinzel", 700))
  .replace("__BARLOW__", font("barlow", 500))
  .replace("__COND__", font("barlow-condensed", 600))
  .replace("__COVER__", data("assets/cover.webp", "image/webp"));
const assets = {};
for (let f of fs.readdirSync("assets"))
  if (/\.(webp|mp3)$/.test(f) && f !== "cover.webp")
    assets[f.split(".")[0]] = data(
      "assets/" + f,
      f.endsWith("mp3") ? "audio/mpeg" : "image/webp",
    );
let code = es.buildSync({
  entryPoints: [process.env.STILL ? "src/inspect.js" : "src/main.js"],
  bundle: true,
  minify: true,
  write: false,
  legalComments: "inline",
  target: "es2021",
}).outputFiles[0].text;
let html = read("src/index.html")
  .replace("__CSS__", () => css)
  .replace("__JS__", () =>
    ("const RES=" + JSON.stringify(assets) + ";\n" + code).replace(
      /<\/script/gi,
      "<\\/script",
    ),
  );
let credits = [
  "three",
  "@fontsource/cinzel",
  "@fontsource/barlow",
  "@fontsource/barlow-condensed",
]
  .map((n) => n + "\n" + read("node_modules/" + n + "/LICENSE"))
  .join("\n\n");
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync(
  "dist/" + (process.env.STILL ? "Test" : "Windhorse-Altai") + ".html",
  html + "\n<!--\n" + credits.replaceAll("--", "—") + "\n-->",
);

// Keep the Finder launch file in sync with each production build.
if (!process.env.STILL) {
  fs.copyFileSync("dist/Windhorse-Altai.html", "Windhorse-Altai.html");
}
