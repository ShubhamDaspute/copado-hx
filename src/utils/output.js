'use strict';
const chalk  = require('chalk');
const Table  = require('cli-table3');
const ora    = require('ora');

function printTable(headers, rows) {
  const t = new Table({ head: headers.map(h => chalk.bold(h)), style: { border: ['grey'] } });
  rows.forEach(r => t.push(r));
  console.log(t.toString());
}

function printJson(data) {
  console.log(JSON.stringify(data, null, 2));
}

function statusColor(status = '') {
  const s = status.toLowerCase();
  if (s.includes('success') || s.includes('completed') || s === 'succeeded') return chalk.green(status);
  if (s.includes('fail') || s.includes('error'))   return chalk.red(status);
  if (s.includes('progress') || s.includes('running') || s.includes('pending')) return chalk.yellow(status);
  return chalk.white(status);
}

async function poll(label, fn, isDone, intervalMs = 5000) {
  const spinner = ora(label).start();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const result = await fn();
        const done   = isDone(result);
        spinner.text = `${label} — ${statusColor(result?.status || result?.data?.status || '...')}`;
        if (done) { spinner.succeed(); resolve(result); }
        else       setTimeout(tick, intervalMs);
      } catch (e) { spinner.fail(); reject(e); }
    };
    tick();
  });
}

function printKeyValue(obj) {
  Object.entries(obj).forEach(([k, v]) => {
    console.log(`  ${chalk.bold.cyan(k.padEnd(20))} ${v}`);
  });
}

module.exports = { printTable, printJson, statusColor, poll, printKeyValue };
