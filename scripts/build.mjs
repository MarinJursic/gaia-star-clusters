// Bundle into one portable document with no external scripts, fonts or data requests.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFile(path.join(root, name), "utf8");
let html = await read("src/template.html"),
  css = await read("src/style.css");
for (const match of Array.from(
  css.matchAll(/url\(["']\.\.\/(assets\/fonts\/[^"']+)["']\)/g),
)) {
  const font = await readFile(path.join(root, match[1]));
  css = css.replace(
    match[0],
    () => `url('data:font/woff2;base64,${font.toString("base64")}')`,
  );
}
html = html.replace(
  '<link rel="stylesheet" href="src/style.css">',
  () => "<style>" + css + "</style>",
);
for (const [id, file] of [
  ["observations", "sample"],
  ["experiment", "results"],
  ["posteriors", "posteriors"],
  ["benchmark-scores", "benchmark/scores"],
]) {
  const json = JSON.stringify(
    JSON.parse(await read("data/" + file + ".json")),
  ).replaceAll("<", "\\u003c");
  html = html.replace(
    'id="' + id + '"></script>',
    () => 'id="' + id + '">' + json + "</script>",
  );
}
const js = await Promise.all(
  ["model", "sky", "chart", "benchmark", "app"].map((s) =>
    read("src/" + s + ".js"),
  ),
);
html = html.replace(
  "<!-- viewer scripts -->",
  () => "<script>\n(()=>{\n" + js.join("\n") + "\n})();\n</script>",
);
const licenses = await Promise.all(
  ["dm-sans", "instrument-serif", "ibm-plex-mono"].map((s) =>
    read("assets/fonts/" + s + "-LICENSE.txt"),
  ),
);
html = html.replace(
  "</body>",
  () =>
    '<script type="text/plain" id="font-licences">' +
    licenses.join("\n\n") +
    "</script></body>",
);
await mkdir(path.join(root, "outputs"), { recursive: true });
await writeFile(path.join(root, "outputs/Star-Cluster-Explorer.html"), html);
console.log(
  "Built outputs/Star-Cluster-Explorer.html (" +
    Buffer.byteLength(html) +
    " bytes)",
);
