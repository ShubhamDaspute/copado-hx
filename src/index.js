#!/usr/bin/env node
'use strict';

require('dotenv').config();
const { Command } = require('commander');
const chalk       = require('chalk');
const pkg         = require('../package.json');

const auth     = require('./commands/auth');
const story    = require('./commands/story');
const pipeline = require('./commands/pipeline');
const test     = require('./commands/test');
const ai       = require('./commands/ai');

const program = new Command();

program
  .name('copado-hx')
  .description(chalk.cyan('Headless Copado CLI — CI/CD, CRT Testing, and AI agents from your terminal'))
  .version(pkg.version, '-v, --version')
  .addHelpText('before', `
  ${chalk.bold.cyan('copado-hx')} ${chalk.dim('— The Headless Copado Developer CLI')}
  `);

program.addCommand(auth);
program.addCommand(story);

program.addCommand(pipeline);
program.addCommand(
  pipeline.commands.find(c => c.name() === 'commit')
    ? (() => {
        const c = new (require('commander').Command)('commit');
        c.description('Commit metadata (shortcut for pipeline commit)');
        c.option('--message <msg>', 'Commit message');
        c.option('--us <id>',       'User story ID');
        c.option('--json',          'Output as JSON');
        c.action((...args) => {
          require('./commands/pipeline').commands
            .find(cmd => cmd.name() === 'commit')
            ._actionHandler(...args);
        });
        return c;
      })()
    : new (require('commander').Command)('commit')
);

program.addCommand(test);
program.addCommand(ai);

program.addCommand(
  (() => {
    const promote = new (require('commander').Command)('promote');
    promote.description('Promote user story to next environment (shortcut)');
    promote.requiredOption('--env <name>', 'Target environment');
    promote.option('--us <id>',            'User story ID');
    promote.option('--validate',           'Validation only');
    promote.option('--json',               'Output as JSON');
    promote.action((...args) => {
      require('./commands/pipeline').commands
        .find(cmd => cmd.name() === 'promote')
        ._actionHandler(...args);
    });
    return promote;
  })()
);

program.addCommand(
  (() => {
    const deploy = new (require('commander').Command)('deploy');
    deploy.description('Deploy to environment (shortcut)');
    deploy.requiredOption('--env <name>', 'Target environment');
    deploy.option('--us <id>',            'User story ID');
    deploy.option('--json',               'Output as JSON');
    deploy.action((...args) => {
      require('./commands/pipeline').commands
        .find(cmd => cmd.name() === 'deploy')
        ._actionHandler(...args);
    });
    return deploy;
  })()
);

program.addCommand(
  (() => {
    const status = new (require('commander').Command)('status');
    status.description('Show pipeline status (shortcut)');
    status.option('--us <id>',  'User story ID');
    status.option('--watch',    'Live-poll');
    status.option('--json',     'Output as JSON');
    status.action((...args) => {
      require('./commands/pipeline').commands
        .find(cmd => cmd.name() === 'status')
        ._actionHandler(...args);
    });
    return status;
  })()
);

program.configureOutput({
  outputError: (str, write) => write(chalk.red(str))
});

program.parse(process.argv);
