'use strict';
const { Command } = require('commander');
const chalk       = require('chalk');
const { crtClient }                    = require('../lib/apiClient');
const { printTable, printJson, poll, statusColor } = require('../utils/output');
const store                            = require('../lib/tokenStore');

function getProjectId(opts) {
  const id = opts.project || store.get('crtProjectId');
  if (!id) {
    console.error(chalk.red('\n  CRT Project ID not set. Run: copado-hx auth login\n'));
    process.exit(1);
  }
  return id;
}

const test = new Command('test');
test.description('Copado Robotic Testing (CRT) operations');

test
  .command('list')
  .description('List available test jobs/suites')
  .option('--project <id>', 'CRT Project ID (overrides stored value)')
  .option('--json',         'Output as JSON')
  .action(async (opts) => {
    const client    = crtClient();
    const projectId = getProjectId(opts);
    const res       = await client.get(`/pace/v4/projects/${projectId}/jobs`);
    const jobs      = res?.data?.jobs || res?.data || [];

    if (opts.json) { printJson(jobs); return; }

    if (!jobs.length) { console.log(chalk.yellow('\n  No test jobs found.\n')); return; }

    printTable(
      ['Job ID', 'Name', 'Type', 'Last Status'],
      jobs.map(j => [
        chalk.cyan(j.id || j.jobId || '-'),
        j.name || '-',
        j.type || '-',
        statusColor(j.lastStatus || j.status || '-')
      ])
    );
  });

test
  .command('run')
  .description('Trigger a CRT test job/suite')
  .option('--suite <id>',   'Suite/Job ID to run')
  .option('--job <id>',     'Job ID to run (alias for --suite)')
  .option('--project <id>', 'CRT Project ID (overrides stored value)')
  .option('--json',         'Output as JSON')
  .action(async (opts) => {
    const jobId     = opts.suite || opts.job;
    if (!jobId) {
      console.error(chalk.red('\n  Provide --suite <id> or --job <id>\n'));
      process.exit(1);
    }
    const client    = crtClient();
    const projectId = getProjectId(opts);

    console.log(chalk.cyan(`\n  Triggering test job ${jobId}...`));
    const res  = await client.post(`/pace/v4/projects/${projectId}/jobs/${jobId}/builds`, {});
    const data = res?.data;

    if (opts.json) { printJson(data); return; }

    const execId = data?.id || data?.buildId || data?.executionId;
    console.log(chalk.green(`\n  Test job triggered.`));
    console.log(`  Execution ID : ${chalk.cyan(execId || '-')}`);
    console.log(`  Status       : ${statusColor(data?.status || 'Pending')}`);
    if (execId) console.log(chalk.dim(`\n  Poll: copado-hx test status --execution ${execId}\n`));
  });

test
  .command('status')
  .description('Poll the status of a test execution')
  .requiredOption('--execution <id>', 'Test execution/build ID')
  .option('--suite <id>',             'Job ID (required if not stored in context)')
  .option('--job <id>',               'Job ID alias')
  .option('--project <id>',           'CRT Project ID')
  .option('--watch',                  'Poll until completion')
  .option('--json',                   'Output as JSON')
  .action(async (opts) => {
    const client    = crtClient();
    const projectId = getProjectId(opts);
    const jobId     = opts.suite || opts.job || store.get('lastCrtJobId');
    const execId    = opts.execution;

    if (!jobId) {
      console.error(chalk.red('\n  Provide --suite <jobId> (the job this execution belongs to)\n'));
      process.exit(1);
    }

    const fetchStatus = async () => {
      const r = await client.get(`/pace/v4/projects/${projectId}/jobs/${jobId}/builds/${execId}`);
      return r?.data;
    };

    if (opts.watch) {
      const result = await poll(
        `  Watching test execution ${execId}`,
        fetchStatus,
        (d) => {
          const s = (d?.status || '').toLowerCase();
          return s === 'succeeded' || s === 'failed' || s.includes('error') || s.includes('complete');
        }
      );
      if (opts.json) { printJson(result); return; }
      console.log(`\n  Final status: ${statusColor(result?.status)}\n`);
    } else {
      const data = await fetchStatus();
      if (opts.json) { printJson(data); return; }
      console.log('');
      console.log(`  Execution : ${chalk.cyan(execId)}`);
      console.log(`  Status    : ${statusColor(data?.status || '-')}`);
      console.log(`  Started   : ${data?.startedAt || '-'}`);
      console.log(`  Duration  : ${data?.duration  || '-'}`);
      console.log('');
    }
  });

test
  .command('results')
  .description('Retrieve test results for a completed execution')
  .requiredOption('--execution <id>', 'Test execution/build ID')
  .option('--suite <id>',             'Job ID')
  .option('--job <id>',               'Job ID alias')
  .option('--project <id>',           'CRT Project ID')
  .option('--format <fmt>',           'Output format: table (default), json, junit')
  .action(async (opts) => {
    const client    = crtClient();
    const projectId = getProjectId(opts);
    const jobId     = opts.suite || opts.job || store.get('lastCrtJobId');
    const execId    = opts.execution;
    const fmt       = opts.format || 'table';

    if (!jobId) {
      console.error(chalk.red('\n  Provide --suite <jobId>\n'));
      process.exit(1);
    }

    const res     = await client.get(`/pace/v4/projects/${projectId}/jobs/${jobId}/builds/${execId}/results`);
    const results = res?.data;

    if (fmt === 'json') { printJson(results); return; }

    if (fmt === 'junit') {
      const tests = results?.tests || results?.testResults || [];
      let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="copado-crt" tests="${tests.length}">\n`;
      tests.forEach(t => {
        xml += `  <testcase name="${t.name}" time="${t.duration || 0}"`;
        if ((t.status || '').toLowerCase() === 'failed') {
          xml += `>\n    <failure message="${t.errorMessage || 'Test failed'}"/>\n  </testcase>\n`;
        } else {
          xml += `/>\n`;
        }
      });
      xml += `</testsuite>`;
      console.log(xml);
      return;
    }

    const tests = results?.tests || results?.testResults || [];
    const passed = tests.filter(t => (t.status||'').toLowerCase() !== 'failed').length;
    const failed = tests.length - passed;

    console.log('');
    console.log(`  ${chalk.bold('Test Results')} — Execution ${chalk.cyan(execId)}`);
    console.log(`  ${chalk.green(`${passed} passed`)}  ${failed ? chalk.red(`${failed} failed`) : chalk.dim('0 failed')}\n`);

    if (tests.length) {
      printTable(
        ['Test Name', 'Status', 'Duration'],
        tests.map(t => [
          t.name || '-',
          statusColor(t.status || '-'),
          t.duration ? `${t.duration}ms` : '-'
        ])
      );
    } else {
      console.log(`  Raw results: ${JSON.stringify(results, null, 2)}`);
    }
    console.log('');
  });

module.exports = test;
