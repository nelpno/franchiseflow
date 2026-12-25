// Rodar: node src/lib/featureFlags.test.mjs
// A chave só liga com `true` literal; tudo o mais é o comportamento atual.
import assert from "node:assert";
import { isFeatureOn, FEATURE_KEYS } from "./featureFlags.js";

const K = FEATURE_KEYS.CREDITO_CLIENTE;

assert.strictEqual(isFeatureOn({ credito_cliente: true }, K), true, "ligada");
assert.strictEqual(isFeatureOn({ credito_cliente: false }, K), false, "desligada");
assert.strictEqual(isFeatureOn({}, K), false, "sem a chave");
assert.strictEqual(isFeatureOn(null, K), false, "RPC devolveu null (sem acesso)");
assert.strictEqual(isFeatureOn(undefined, K), false, "ainda carregando / erro");
assert.strictEqual(isFeatureOn({ credito_cliente: "true" }, K), false, "string não liga");
assert.strictEqual(isFeatureOn({ credito_cliente: 1 }, K), false, "número não liga");
assert.strictEqual(isFeatureOn([true], K), false, "array não liga");
assert.strictEqual(isFeatureOn({ outra: true }, K), false, "outra chave não vaza");

console.log("featureFlags: 9 casos ok");
