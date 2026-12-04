// Copies the website into www/ so it ships inside the app.
import fs from "node:fs";
const files = ["index.html", "styles.css", "app.js", "config.js", "booking-core.js"];
fs.rmSync("www", { recursive: true, force: true });
fs.mkdirSync("www");
for (const f of files) fs.copyFileSync(`../${f}`, `www/${f}`);
console.log(`Copied ${files.length} files to www/`);
