// node src/lib/versaoVelha.test.mjs
import assert from "node:assert/strict";
import { ehErroDaRecarga, ehErroDeVersaoVelha } from "./versaoVelha.js";

const sim = [
  "Failed to fetch dynamically imported module: https://app/assets/x.js",
  "Importing a module script failed.",
  "undefined is not an object (evaluating 'e._result.default')",
  "Cannot read properties of undefined (reading 'default')",
  "Unable to preload CSS for /assets/x.css",
];
const nao = ["Cannot read properties of undefined (reading 'map')", "x.default_value is not a function", "", undefined];
for (const m of sim) assert.equal(ehErroDeVersaoVelha(new Error(m)), true, m);
for (const m of nao) assert.equal(ehErroDeVersaoVelha(m === undefined ? undefined : new Error(m)), false, String(m));
assert.equal(ehErroDaRecarga(new Error(sim[2])), true);
console.log("versaoVelha.test.mjs: ok");
