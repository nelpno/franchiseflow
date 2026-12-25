// node src/lib/instalarApp.test.mjs
import assert from "node:assert/strict";
import { ondeEstou, conviteGuardado, instalar } from "./instalarApp.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; SM-A155M) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";

assert.equal(ondeEstou({ userAgent: IPHONE }), "iphone");
assert.equal(ondeEstou({ userAgent: ANDROID }), "droid");
assert.equal(ondeEstou({ userAgent: WINDOWS, maxTouchPoints: 10 }), null);
assert.equal(ondeEstou({ userAgent: MAC }), null);
assert.equal(ondeEstou({ userAgent: MAC, maxTouchPoints: 5 }), "iphone");
assert.equal(ondeEstou({ userAgent: IPHONE, standalone: true }), "app");
assert.equal(ondeEstou(), null);
assert.equal(conviteGuardado(), null);
assert.equal(await instalar(), false);

console.log("9 conferências de instalarApp passaram.");
