'use strict';
const { Command } = require('commander');
const chalk       = require('chalk');
const readline    = require('readline');
const store       = require('../lib/tokenStore');
const { cicdClient } = require('../lib/apiClient');
const { printKeyValue } = require('../utils/output');

function prompt(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, ans => { rl.close(); resolve(ans.trim()); });
  });
}

const auth = new Command('auth');
auth.description('Manage authentication credentials');

auth
  .command('login')
  .description('Save API credentials for all Copado surfaces')
  .option('--cicd-url <url>',    'Copado CI/CD base URL')
  .option('--cicd-token <token>','Copado CI/CD API token')
  .option('--crt-url <url>',     'CRT base URL (default: https://api.copado.com)')
  .option('--crt-pak <key>',     'CRT Personal Access Key')
  .option('--crt-project <id>',  'CRT Project ID')
  .option('--ai-token <token>',  'Copado AI API token')
  .option('--ai-url <url>',      'AI base URL (default: https://copadogpt-api.robotic.copado.com)')
  .action(async (opts) => {
    console.log(chalk.bold.cyan('\n  copado-hx auth login\n'));

    const cicdUrl    = opts.cicdUrl    || await prompt('  Copado CI/CD base URL: ');
    const cicdToken  = opts.cicdToken  || await prompt('  Copado CI/CD API token: ');
    const crtPak     = opts.crtPak     || await prompt('  CRT Personal Access Key (PAK): ');
    const crtProject = opts.crtProject || await prompt('  CRT Project ID: ');
    const aiToken    = opts.aiToken    || await prompt('  Copado AI API token: ');

    store.save({
      cicdBaseUrl:  cicdUrl,
      cicdToken,
      crtBaseUrl:   opts.crtUrl  || 'https://api.copado.com',
      crtPak,
      crtProjectId: crtProject,
      aiToken,
      aiBaseUrl:    opts.aiUrl   || 'https://copadogpt-api.robotic.copado.com'
    });

    console.log(chalk.green('\n  Credentials saved securely.\n'));
    console.log(chalk.dim('  Tip: credentials are stored encrypted on your machine, never in your project files.\n'));
  });

auth
  .command('status')
  .description('Show current authentication status')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    const cicdUrl    = store.get('cicdBaseUrl');
    const cicdToken  = store.get('cicdToken');
    const crtPak     = store.get('crtPak');
    const aiToken    = store.get('aiToken');
    const projectId  = store.get('crtProjectId');

    const isAuth = !!(cicdToken && crtPak && aiToken);

    if (opts.json) {
      console.log(JSON.stringify({
        authenticated: isAuth,
        cicdUrl,
        cicdToken: cicdToken ? '***' + cicdToken.slice(-4) : null,
        crtPak:    crtPak    ? '***' + crtPak.slice(-4)    : null,
        aiToken:   aiToken   ? '***' + aiToken.slice(-4)   : null,
        crtProjectId: projectId
      }, null, 2));
      return;
    }

    console.log('');
    if (isAuth) {
      console.log(chalk.green('  Authenticated\n'));
    } else {
      console.log(chalk.red('  Not authenticated — run `copado-hx auth login`\n'));
    }

    printKeyValue({
      'CI/CD URL':    cicdUrl         || chalk.red('not set'),
      'CI/CD token':  cicdToken       ? chalk.green('***' + cicdToken.slice(-4)) : chalk.red('not set'),
      'CRT PAK':      crtPak          ? chalk.green('***' + crtPak.slice(-4))    : chalk.red('not set'),
      'CRT project':  projectId       || chalk.red('not set'),
      'AI token':     aiToken         ? chalk.green('***' + aiToken.slice(-4))   : chalk.red('not set')
    });
    console.log('');
  });

auth
  .command('logout')
  .description('Clear all stored credentials')
  .action(() => {
    store.clear();
    console.log(chalk.yellow('\n  All credentials cleared.\n'));
  });

module.exports = auth;
