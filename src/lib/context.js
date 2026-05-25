'use strict';
const fs   = require('fs');
const path = require('path');

const CTX_FILE = path.join(process.cwd(), '.copado-hx.json');

function load() {
  if (!fs.existsSync(CTX_FILE)) return {};
  try { return JSON.parse(fs.readFileSync(CTX_FILE, 'utf8')); }
  catch { return {}; }
}

function save(data) {
  const current = load();
  fs.writeFileSync(CTX_FILE, JSON.stringify({ ...current, ...data }, null, 2));
}

function get(key) { return load()[key]; }
function clear()  { if (fs.existsSync(CTX_FILE)) fs.unlinkSync(CTX_FILE); }

module.exports = { load, save, get, clear, CTX_FILE };
