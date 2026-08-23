import { readFile, writeFile } from "node:fs/promises";

const replacements = [
  {
    file: "node_modules/vinext/dist/server/middleware-response-headers.js",
    from: "\tfor (const [key, value] of middlewareHeaders) {\n",
    to: "\tfor (const [key, value] of middlewareHeaders) {\n\t\tif ([...value].some((character) => character.codePointAt(0) > 255)) continue;\n",
  },
  {
    file: "node_modules/vinext/dist/server/app-page-response.js",
    from: "\tif (options.linkHeader) headers.set(\"Link\", options.linkHeader);\n",
    to: "\tif (options.linkHeader && ![...options.linkHeader].some((character) => character.codePointAt(0) > 255)) headers.set(\"Link\", options.linkHeader);\n",
  },
  {
    file: "node_modules/vinext/dist/server/app-page-stream.js",
    from: "\tif (options.fontLinkHeader) headers.set(\"Link\", options.fontLinkHeader);\n",
    to: "\tif (options.fontLinkHeader && ![...options.fontLinkHeader].some((character) => character.codePointAt(0) > 255)) headers.set(\"Link\", options.fontLinkHeader);\n",
  },
];

for (const replacement of replacements) {
  const source = await readFile(replacement.file, "utf8");
  if (source.includes(replacement.to)) continue;
  if (!source.includes(replacement.from)) {
    throw new Error(`Vinext header patch no longer matches ${replacement.file}`);
  }
  await writeFile(replacement.file, source.replace(replacement.from, replacement.to));
}
