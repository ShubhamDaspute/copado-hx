'use strict';
const axios  = require('axios');
const chalk  = require('chalk');
const store  = require('./tokenStore');

function handleError(err, surface) {
  if (err.response) {
    const { status, data } = err.response;
    const msg = data?.message || data?.error || JSON.stringify(data);
    console.error(chalk.red(`\n[${surface}] API Error ${status}: ${msg}`));
    if (status === 401) console.error(chalk.yellow('Hint: run `copado-hx auth login` to re-authenticate.'));
    if (status === 403) console.error(chalk.yellow('Hint: check your API key has the required permissions.'));
  } else {
    console.error(chalk.red(`\n[${surface}] Network error: ${err.message}`));
  }
  process.exit(1);
}

function cicdClient() {
  const baseURL = store.get('cicdBaseUrl');
  const token   = store.get('cicdToken');
  if (!baseURL || !token) {
    console.error(chalk.red('Not authenticated. Run: copado-hx auth login'));
    process.exit(1);
  }
  const client = axios.create({ baseURL, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  client.interceptors.response.use(r => r, e => { handleError(e, 'CI/CD'); });
  return client;
}

function crtClient() {
  const baseURL     = store.get('crtBaseUrl')     || 'https://api.copado.com';
  const pak         = store.get('crtPak');
  const projectId   = store.get('crtProjectId');
  if (!pak) {
    console.error(chalk.red('CRT PAK not configured. Run: copado-hx auth login --crt-pak <key>'));
    process.exit(1);
  }
  const client = axios.create({ baseURL, headers: { Authorization: `Bearer ${pak}`, 'Content-Type': 'application/json' } });
  client.interceptors.response.use(r => r, e => { handleError(e, 'CRT'); });
  client._projectId = projectId;
  return client;
}

function aiClient() {
  const baseURL = store.get('aiBaseUrl') || 'https://copadogpt-api.robotic.copado.com';
  const token   = store.get('aiToken');
  if (!token) {
    console.error(chalk.red('AI token not configured. Run: copado-hx auth login --ai-token <key>'));
    process.exit(1);
  }
  const client = axios.create({ baseURL, headers: { 'X-Authorization': token, 'Content-Type': 'application/json' } });
  client.interceptors.response.use(r => r, e => { handleError(e, 'AI'); });
  return client;
}

module.exports = { cicdClient, crtClient, aiClient };
