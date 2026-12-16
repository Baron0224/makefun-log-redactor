import { readFileSync, writeFileSync, readdirSync, mkdirSync, chmodSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const inBase = inDir.endsWith('/') ? inDir : inDir + '/';
const outBase = outDir.endsWith('/') ? outDir : outDir + '/';

let id = '';
for (const name of readdirSync(inDir)) {
  if (name.endsWith('.in')) { id = name.slice(0, -3); break; }
}

// latin1 maps bytes 1:1 to chars 0-255. Every pattern names only ASCII
// characters and \b (no u flag) treats every char >= 128 as a non-word
// char, exactly as it treats a decoded non-ASCII character, so matching
// on the latin1 view gives the same matches as on the UTF-8 text while
// keeping the string one-byte and skipping UTF-8 decode/encode.
let s = readFileSync(inBase + id + '.in').toString('latin1');

const KEYS = /(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g;
const CARDS = /\b(?:\d{4}[- ]?){3}\d{4}\b/g;
// Every pattern needs at least one of '_', '@' or a digit, so a log
// with none of them (blank-line files, value-free logs) is already
// sanitized: one scan replaces three passes.
const ANY_TRIGGER = /[_@0-9]/;

if (ANY_TRIGGER.test(s)) {
// Pass 1: keys.
s = s.replace(KEYS, '[KEY]');

// Pass 2: emails. The regex /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
// is quadratic on long local-part runs (it retries the greedy run at every
// start position), so emails are found by scanning '@' positions instead.
// For a given '@', the regex's local part must be the maximal run of
// local-part characters ending right before it (a shorter local part would
// need '@' where a local-part character stands), and its domain part is
// the maximal [A-Za-z0-9.-] run after it, ending at the rightmost dot in
// that run that has at least one domain character before it and at least
// two letters right after it, with the letters taken greedily. Matches
// resume after the previous match's end, which bounds the local run.
const LOCAL = new Uint8Array(256);
const DOMAIN = new Uint8Array(256);
const LETTER = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const alnum = (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  if (alnum || c === 46 || c === 95 || c === 37 || c === 43 || c === 45) LOCAL[c] = 1;
  if (alnum || c === 46 || c === 45) DOMAIN[c] = 1;
  if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) LETTER[c] = 1;
}

{
  const n = s.length;
  let out = null;
  let last = 0;
  let pos = 0;
  while (true) {
    const at = s.indexOf('@', pos);
    if (at < 0) break;
    let start = at;
    while (start > pos && LOCAL[s.charCodeAt(start - 1)]) start--;
    if (start === at) { pos = at + 1; continue; }
    let dEnd = at + 1;
    while (dEnd < n && DOMAIN[s.charCodeAt(dEnd)]) dEnd++;
    let matchEnd = -1;
    for (let d = dEnd - 1; d > at + 1; d--) {
      if (s.charCodeAt(d) === 46) {
        let e = d + 1;
        while (e < n && LETTER[s.charCodeAt(e)]) e++;
        if (e - d >= 3) { matchEnd = e; break; }
      }
    }
    if (matchEnd < 0) { pos = at + 1; continue; }
    if (out === null) out = [];
    out.push(s.slice(last, start), '[EMAIL]');
    last = matchEnd;
    pos = matchEnd;
  }
  if (out !== null) {
    out.push(s.slice(last));
    s = out.join('');
  }
}

// Pass 3: cards.
s = s.replace(CARDS, '[CARD]');
}

try { mkdirSync(outDir, { recursive: true }); } catch {}
const outPath = outBase + id + '.out';
writeFileSync(outPath, s, 'latin1');
try { chmodSync(outPath, 0o644); } catch {}
