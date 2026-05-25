'use strict';
const { Command } = require('commander');
const chalk       = require('chalk');
const { cicdClient }               = require('../lib/apiClient');
const { printTable, printJson }    = require('../utils/output');
const context                      = require('../lib/context');

const story = new Command('story');
story.description('Manage Copado user stories');

story
  .command('list')
  .description('List user stories')
  .option('--pipeline <id>',  'Filter by pipeline ID')
  .option('--status <status>','Filter by status (e.g. "In Progress")')
  .option('--mine',           'Only show stories assigned to me (default)')
  .option('--json',           'Output as JSON')
  .action(async (opts) => {
    const client = cicdClient();
    const params = {};
    if (opts.pipeline) params.pipelineId = opts.pipeline;
    if (opts.status)   params.status     = opts.status;

    const res  = await client.get('/user-stories', { params });
    const list = res?.data?.records || res?.data || [];

    if (opts.json) { printJson(list); return; }

    if (!list.length) { console.log(chalk.yellow('\n  No user stories found.\n')); return; }

    printTable(
      ['ID', 'Title', 'Status', 'Pipeline', 'Environment'],
      list.map(s => [
        chalk.cyan(s.id || s.Id || '-'),
        s.title || s.Name || '-',
        s.status || s.Status || '-',
        s.pipelineName || s.pipeline || '-',
        s.environment || '-'
      ])
    );
  });

story
  .command('set')
  .description('Set the working user story context')
  .requiredOption('--id <id>', 'User story ID (e.g. US-1234)')
  .action(async (opts) => {
    const client = cicdClient();
    const res    = await client.get(`/user-stories/${opts.id}`);
    const data   = res?.data;

    context.save({
      storyId:    opts.id,
      storyTitle: data?.title || data?.Name || opts.id,
      storyEnv:   data?.environment || null,
      pipeline:   data?.pipelineId  || null
    });

    console.log(chalk.green(`\n  Working context set: ${opts.id} — ${data?.title || opts.id}\n`));
  });

story
  .command('show')
  .description('Show current user story context and metadata scope')
  .option('--json', 'Output as JSON')
  .action(async (opts) => {
    const storyId = context.get('storyId');
    if (!storyId) {
      console.error(chalk.red('\n  No story context set. Run: copado-hx story set --id <id>\n'));
      process.exit(1);
    }

    const client = cicdClient();
    const res    = await client.get(`/user-stories/${storyId}`);
    const data   = res?.data;

    if (opts.json) { printJson(data); return; }

    console.log('');
    console.log(chalk.bold.cyan(`  User Story: ${storyId}`));
    console.log('');
    console.log(`  Title       : ${data?.title || data?.Name || '-'}`);
    console.log(`  Status      : ${data?.status || '-'}`);
    console.log(`  Pipeline    : ${data?.pipelineName || data?.pipelineId || '-'}`);
    console.log(`  Environment : ${data?.environment || '-'}`);
    console.log(`  Assignee    : ${data?.assignee || '-'}`);
    if (data?.metadataItems?.length) {
      console.log(`\n  Metadata scope (${data.metadataItems.length} items):`);
      data.metadataItems.slice(0, 10).forEach(m =>
        console.log(`    ${chalk.dim('•')} ${m.type || ''} / ${m.name || m}`)
      );
      if (data.metadataItems.length > 10)
        console.log(chalk.dim(`    ... and ${data.metadataItems.length - 10} more`));
    }
    console.log('');
  });

story
  .command('create')
  .description('Create a new user story')
  .requiredOption('--title <title>',    'Story title')
  .requiredOption('--pipeline <id>',    'Pipeline ID')
  .option('--description <desc>',       'Story description')
  .option('--json',                     'Output as JSON')
  .action(async (opts) => {
    const client = cicdClient();
    const res    = await client.post('/user-stories', {
      title:       opts.title,
      pipelineId:  opts.pipeline,
      description: opts.description || ''
    });
    const data = res?.data;

    if (opts.json) { printJson(data); return; }

    console.log(chalk.green(`\n  User story created: ${data?.id || data?.Id}\n`));
    console.log(`  Title: ${data?.title || opts.title}`);
    console.log(`  Run: copado-hx story set --id ${data?.id || data?.Id}\n`);
  });

module.exports = story;
