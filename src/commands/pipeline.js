'use strict';
const { Command } = require('commander');
const chalk       = require('chalk');
const readline    = require('readline');
const { cicdClient }                   = require('../lib/apiClient');
const { printJson, statusColor, poll } = require('../utils/output');
const context                          = require('../lib/context');

function confirm(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(chalk.yellow(`\n  ${question} (yes/no): `), ans => {
      rl.close();
      resolve(ans.toLowerCase().startsWith('y'));
    });
  });
}

function requireStoryContext() {
  const storyId = context.get('storyId');
  if (!storyId) {
    console.error(chalk.red('\n  No story context set. Run: copado-hx story set --id <id>\n'));
    process.exit(1);
  }
  return storyId;
}

async function pollJob(client, jobExecutionId, label) {
  return poll(
    label,
    () => client.get(`/job-executions/${jobExecutionId}`).then(r => r?.data),
    (data) => {
      const s = (data?.status || '').toLowerCase();
      return s.includes('success') || s.includes('fail') || s.includes('error') || s.includes('completed');
    }
  );
}

const pipeline = new Command('pipeline');
pipeline.description('CI/CD pipeline operations (commit, promote, deploy, status)');

pipeline
  .command('commit')
  .description('Commit metadata changes from the current user story')
  .option('--message <msg>', 'Commit message')
  .option('--us <id>',       'User story ID (overrides context)')
  .option('--json',          'Output as JSON')
  .action(async (opts) => {
    const storyId = opts.us || requireStoryContext();
    const client  = cicdClient();
    const message = opts.message || `feat: commit from copado-hx [${storyId}]`;

    console.log(chalk.cyan(`\n  Committing metadata for ${storyId}...`));
    const res  = await client.post('/actions/commit', { userStoryId: storyId, message });
    const data = res?.data;

    if (opts.json) { printJson(data); return; }

    const jobId = data?.jobExecutionId || data?.jobId;
    if (jobId) {
      const result = await pollJob(client, jobId, `  Waiting for commit job ${jobId}`);
      console.log(`\n  Status : ${statusColor(result?.status)}`);
      if (result?.commitId) console.log(`  Commit : ${chalk.cyan(result.commitId)}`);
    } else {
      console.log(chalk.green(`\n  Commit triggered.`));
      console.log(`  Response: ${JSON.stringify(data)}\n`);
    }
  });

pipeline
  .command('promote')
  .description('Promote user story to the next environment')
  .requiredOption('--env <name>', 'Target environment (e.g. UAT, SIT, PROD)')
  .option('--us <id>',           'User story ID (overrides context)')
  .option('--validate',          'Run validation-only (no actual deployment)')
  .option('--json',              'Output as JSON')
  .action(async (opts) => {
    const storyId  = opts.us || requireStoryContext();
    const client   = cicdClient();
    const endpoint = opts.validate ? '/actions/validate' : '/actions/promote';
    const label    = opts.validate ? 'Validation' : 'Promotion';

    console.log(chalk.cyan(`\n  ${label} to ${opts.env} for ${storyId}...`));
    const res  = await client.post(endpoint, { userStoryId: storyId, environment: opts.env });
    const data = res?.data;

    if (opts.json) { printJson(data); return; }

    const jobId = data?.jobExecutionId || data?.jobId;
    if (jobId) {
      const result = await pollJob(client, jobId, `  Waiting for ${label.toLowerCase()} job ${jobId}`);
      console.log(`\n  Status      : ${statusColor(result?.status)}`);
      console.log(`  Execution ID: ${chalk.cyan(jobId)}\n`);
    } else {
      console.log(chalk.green(`\n  ${label} triggered.`));
      console.log(`  Response: ${JSON.stringify(data)}\n`);
    }
  });

pipeline
  .command('deploy')
  .description('Deploy to an environment (requires explicit human approval for PROD)')
  .requiredOption('--env <name>', 'Target environment')
  .option('--us <id>',           'User story ID (overrides context)')
  .option('--json',              'Output as JSON')
  .action(async (opts) => {
    const storyId = opts.us || requireStoryContext();
    const client  = cicdClient();
    const isProd  = opts.env.toLowerCase().includes('prod');

    if (isProd) {
      console.log(chalk.red.bold('\n  PRODUCTION DEPLOYMENT REQUESTED'));
      console.log(chalk.yellow(`  Story: ${storyId} → Environment: ${opts.env}`));
      const ok = await confirm('I am about to deploy to PRODUCTION. Please confirm to proceed.');
      if (!ok) {
        console.log(chalk.yellow('\n  Deployment cancelled by user.\n'));
        process.exit(0);
      }
    }

    console.log(chalk.cyan(`\n  Deploying ${storyId} to ${opts.env}...`));
    const res  = await client.post('/actions/deploy', { userStoryId: storyId, environment: opts.env });
    const data = res?.data;

    if (opts.json) { printJson(data); return; }

    const jobId = data?.jobExecutionId || data?.jobId;
    if (jobId) {
      const result = await pollJob(client, jobId, `  Waiting for deployment job ${jobId}`);
      console.log(`\n  Status      : ${statusColor(result?.status)}`);
      console.log(`  Execution ID: ${chalk.cyan(jobId)}\n`);
    } else {
      console.log(chalk.green(`\n  Deployment triggered.`));
      console.log(`  Response: ${JSON.stringify(data)}\n`);
    }
  });

pipeline
  .command('status')
  .description('Show pipeline status for current user story')
  .option('--us <id>',  'User story ID (overrides context)')
  .option('--watch',    'Live-poll until completion')
  .option('--json',     'Output as JSON')
  .action(async (opts) => {
    const storyId = opts.us || requireStoryContext();
    const client  = cicdClient();

    const fetch = async () => {
      const res = await client.get(`/user-stories/${storyId}`);
      return res?.data;
    };

    if (opts.watch) {
      const result = await poll(
        `  Watching pipeline status for ${storyId}`,
        fetch,
        (d) => {
          const s = (d?.pipelineStatus || d?.status || '').toLowerCase();
          return s.includes('success') || s.includes('fail') || s.includes('error');
        }
      );
      if (opts.json) { printJson(result); return; }
      console.log(`\n  Final status: ${statusColor(result?.pipelineStatus || result?.status)}\n`);
    } else {
      const data = await fetch();
      if (opts.json) { printJson(data); return; }
      console.log('');
      console.log(`  Story     : ${chalk.cyan(storyId)}`);
      console.log(`  Status    : ${statusColor(data?.pipelineStatus || data?.status || '-')}`);
      console.log(`  Last job  : ${data?.lastJobExecutionId || '-'}`);
      console.log('');
    }
  });

module.exports = pipeline;
