'use strict';
const { Command } = require('commander');
const chalk       = require('chalk');
const readline    = require('readline');
const { aiClient }     = require('../lib/apiClient');
const { printJson }    = require('../utils/output');
const context          = require('../lib/context');
const store            = require('../lib/tokenStore');

const VALID_AGENTS = ['plan', 'build', 'test', 'release', 'operate'];

const AGENT_DESCRIPTIONS = {
  plan:    'User story refinement, conflict detection, sprint planning',
  build:   'Code generation, metadata analysis, Apex review',
  test:    'CRT QWord script generation, coverage advice',
  release: 'Deployments, job error analysis, release notes',
  operate: 'Post-release docs, change management, training materials'
};

function validateAgent(agentId) {
  if (!VALID_AGENTS.includes(agentId)) {
    console.error(chalk.red(`\n  Invalid agent: "${agentId}"`));
    console.error(chalk.yellow(`  Valid agents: ${VALID_AGENTS.join(' | ')}\n`));
    VALID_AGENTS.forEach(a => console.error(`    ${chalk.cyan(a.padEnd(10))} ${AGENT_DESCRIPTIONS[a]}`));
    console.error('');
    process.exit(1);
  }
}

async function startDialogue(client, agentId, orgId) {
  const res = await client.post('/dialogues', {
    agentId,
    organizationId: orgId || store.get('orgId') || undefined
  });
  return res?.data?.id || res?.data?.dialogueId;
}

async function sendMessage(client, dialogueId, message) {
  const res = await client.post(`/dialogues/${dialogueId}/messages`, { message });
  return res?.data;
}

function buildContextPrompt(userPrompt, opts) {
  const storyId = opts.us || context.get('storyId');
  if (!storyId) return userPrompt;
  return `[Context: User Story ${storyId}]\n\n${userPrompt}`;
}

const ai = new Command('ai');
ai.description('Interact with Copado\'s 5 specialist AI agents');

ai
  .command('ask')
  .description('Send a single prompt to a Copado AI agent')
  .requiredOption('--agent <id>', `Agent to use: ${VALID_AGENTS.join(' | ')}`)
  .argument('<prompt>', 'Your prompt or question')
  .option('--us <id>',    'Scope to a specific user story')
  .option('--org <id>',   'Organisation ID')
  .option('--json',       'Output as JSON')
  .action(async (prompt, opts) => {
    validateAgent(opts.agent);
    const client = aiClient();

    console.log(chalk.dim(`\n  [${opts.agent.toUpperCase()} AGENT]  thinking...\n`));

    const dialogueId = await startDialogue(client, opts.agent, opts.org);
    if (!dialogueId) {
      console.error(chalk.red('  Failed to start dialogue. Check your AI token.\n'));
      process.exit(1);
    }

    const fullPrompt = buildContextPrompt(prompt, opts);
    const response   = await sendMessage(client, dialogueId, fullPrompt);

    if (opts.json) { printJson({ dialogueId, agent: opts.agent, prompt, response }); return; }

    const text = response?.message || response?.content || response?.text || JSON.stringify(response);
    console.log(chalk.bold.cyan(`  ${opts.agent.toUpperCase()} AGENT\n`));
    console.log(`${text}\n`);
  });

ai
  .command('chat')
  .description('Open an interactive multi-turn chat session with a Copado AI agent')
  .requiredOption('--agent <id>', `Agent to use: ${VALID_AGENTS.join(' | ')}`)
  .option('--us <id>',    'Scope to a specific user story')
  .option('--org <id>',   'Organisation ID')
  .action(async (opts) => {
    validateAgent(opts.agent);
    const client = aiClient();

    console.log(chalk.bold.cyan(`\n  copado-hx AI Chat — ${opts.agent.toUpperCase()} Agent`));
    console.log(chalk.dim(`  ${AGENT_DESCRIPTIONS[opts.agent]}`));
    console.log(chalk.dim('  Type your message and press Enter. Type "exit" or Ctrl+C to quit.\n'));

    const dialogueId = await startDialogue(client, opts.agent, opts.org);
    if (!dialogueId) {
      console.error(chalk.red('  Failed to start dialogue. Check your AI token.\n'));
      process.exit(1);
    }

    const storyId = opts.us || context.get('storyId');
    if (storyId) {
      console.log(chalk.dim(`  Context: User Story ${storyId}\n`));
    }

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

    const ask = () => {
      rl.question(chalk.green('  You: '), async (input) => {
        const line = input.trim();
        if (!line) { ask(); return; }
        if (line.toLowerCase() === 'exit' || line.toLowerCase() === 'quit') {
          console.log(chalk.dim('\n  Session ended.\n'));
          rl.close();
          return;
        }

        const prompt = storyId && !line.includes(storyId)
          ? `[User Story ${storyId}] ${line}`
          : line;

        try {
          console.log(chalk.dim(`\n  [${opts.agent.toUpperCase()}] thinking...`));
          const response = await sendMessage(client, dialogueId, prompt);
          const text = response?.message || response?.content || response?.text || JSON.stringify(response);
          console.log(chalk.bold.cyan(`\n  ${opts.agent.toUpperCase()}: `) + text + '\n');
        } catch (e) {
          console.error(chalk.red(`  Error: ${e.message}\n`));
        }
        ask();
      });
    };

    ask();
  });

ai
  .command('agents')
  .description('List all available Copado AI agents')
  .action(() => {
    console.log(chalk.bold('\n  Copado AI Agents\n'));
    VALID_AGENTS.forEach(a => {
      console.log(`  ${chalk.cyan.bold(('--agent ' + a).padEnd(18))} ${AGENT_DESCRIPTIONS[a]}`);
    });
    console.log('');
  });

module.exports = ai;
