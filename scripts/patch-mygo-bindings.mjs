#!/usr/bin/env node
// Rewrites the import line of the MyGo-generated TypeScript client so it uses
// the in-repo runtime shim instead of the `mygo-runtime` npm package. Run after
// `go tool mygo generate` (see `pnpm generate:mygo`). The generated file says
// "DO NOT EDIT"; this keeps the edit reproducible instead of manual.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const bindings = path.resolve(here, "../src/lib/mygo/bindings.ts");

const source = readFileSync(bindings, "utf8");
const patched = source.replace(
  /import \{ bind, event \} from "mygo-runtime";/,
  'import { bind, event } from "./runtime";',
);

if (patched === source) {
  console.log("patch-mygo-bindings: import already local or not found; nothing to do");
} else {
  writeFileSync(bindings, patched);
  console.log("patch-mygo-bindings: rewrote mygo-runtime import to ./runtime");
}
