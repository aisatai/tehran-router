#!/usr/bin/env node
/* CI test runner: loads the built single-file app in a minimal headless DOM,
 * runs one of the browser test suites (day|battery|geo|crit|feat|prop) by
 * evaluating scripts/<suite>_test.js in the page, and prints PASS/FAIL.
 *
 * No puppeteer: the app is plain JS with a tiny DOM surface, so we run it
 * inside jsdom-style shims... but jsdom isn't installed either. Instead we
 * use the page itself via a data: URL and the Node `vm` + minimal DOM stubs.
 * Simplest robust path in CI: chrome headless is not guaranteed either — so
 * we execute the suite with the app's pure-logic layer only (core.js +
 * router.js expose window.__TY & planAll) and stub the few DOM calls. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const suite = process.argv[2];
const file = path.join(__dirname, suite + '_test.js');
const code = fs.readFileSync(file, 'utf8');

const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'tehran-router.html'), 'utf8');

/* --- extract the inline <script> bodies from the built app --- */
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (!scripts.length) { console.error('no inline scripts found'); process.exit(1); }

/* --- minimal DOM/browser stubs the app touches at load --- */
function makeEl() {
  const el = {
    style: {}, dataset: {}, classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    children: [], _listeners: {},
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
    removeEventListener(){}, appendChild(c) { this.children.push(c); return c; },
    remove(){}, querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    setAttribute(){}, getAttribute(){ return null; }, closest(){ return null; },
    insertAdjacentHTML(){}, insertBefore(){ return null; }, textContent: '', innerHTML: '', value: '', focus(){},
    getBoundingClientRect(){ return { left:0, top:0, right:0, bottom:0, width:0, height:0 }; },
  };
  return el;
}
const elements = {};
/* the app reads its whole dataset from <script type="application/json"
 * id="app-data"> — feed the real JSON so core.js parses actual data. */
const appDataNode = html.match(/<script[^>]*id="app-data"[^>]*>([\s\S]*?)<\/script>/);
const APP_DATA_JSON = appDataNode ? appDataNode[1] : '';
const document = {
  documentElement: makeEl(), body: makeEl(), head: makeEl(),
  getElementById(id) {
    if (id === 'app-data') { const e = makeEl(); e.textContent = APP_DATA_JSON; return e; }
    return elements[id] || (elements[id] = makeEl());
  },
  querySelector() { return makeEl(); },
  querySelectorAll() { return []; },
  createElement() { return makeEl(); }, createElementNS() { return makeEl(); },
  createComment() { return makeEl(); }, createDocumentFragment() { return makeEl(); },
  createTextNode() { return makeEl(); },
  addEventListener(){}, removeEventListener(){},
  readyState: 'complete', visibilityState: 'visible',
  hidden: false, title: '', cookie: '',
};
const localStorageMap = new Map();
const sandbox = {
  console, document, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON,
  Map, Set, Promise, Error, TypeError, Infinity, NaN,
  fetch: () => Promise.resolve({ ok: false, status: 0, json: () => Promise.resolve({}), text: () => Promise.resolve('') }),
  navigator: { userAgent: 'ci', geolocation: { getCurrentPosition(ok, err) { err && err({ code: 1, message: 'ci' }); }, watchPosition() { return 0; }, clearWatch(){} }, language: 'fa-IR', onLine: true, clipboard: { writeText: () => Promise.resolve() } },
  localStorage: { getItem: k => localStorageMap.get(k) ?? null, setItem: (k, v) => localStorageMap.set(k, String(v)), removeItem: k => localStorageMap.delete(k), clear: () => localStorageMap.clear(), key: i => [...localStorageMap.keys()][i] ?? null, get length() { return localStorageMap.size; } },
  location: { hash: '', href: 'file:///', protocol: 'file:', search: '', reload(){} },
  window: undefined, // set below
  alert(){}, confirm(){ return false; }, open(){ return null; }, requestAnimationFrame(f){ return setTimeout(f, 0); },
  matchMedia(){ return { matches: false, addEventListener(){}, removeEventListener(){} }; },
  CustomEvent: class { constructor(t, o) { Object.assign(this, o); } },
  getSelection(){ return { addRange(){}, removeAllRanges(){} }; },
  addEventListener(){}, removeEventListener(){},
  performance: { now: () => Date.now() },
  history: { pushState(){}, replaceState(){} },
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

/* single shared scope so top-level consts from core.js stay visible to
 * router.js/main.js AND to the test itself: the suite is appended to the
 * app code and the last expression is captured via a wrapper. */
/* suite files are `(function(){ ... })()` IIFIs returning a string — assign
 * the whole IIFE to a global from inside the same script scope, so the suite
 * sees core/router consts (separate runInContext calls isolate scopes). */
const wrapped = scripts.join('\n;\n') + '\n;globalThis.__RESULT = ' + code + ';'; 
let out;
try {
  vm.runInContext(wrapped, sandbox, { timeout: 300000 });
  out = sandbox.__RESULT;
} catch (e) {
  out = 'FAIL: ' + String(e);
}
console.log(`[${suite}]`, out);
const ok = String(out).includes('PASS') && !String(out).includes('FAIL');
process.exit(ok ? 0 : 1);
