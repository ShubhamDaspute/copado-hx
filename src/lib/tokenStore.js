'use strict';
const Conf = require('conf');

const store = new Conf({
  projectName: 'copado-hx',
  encryptionKey: 'copado-hx-secure-store-v1',
  schema: {
    cicdToken:    { type: 'string' },
    cicdBaseUrl:  { type: 'string' },
    crtPak:       { type: 'string' },
    crtBaseUrl:   { type: 'string' },
    crtProjectId: { type: 'string' },
    aiToken:      { type: 'string' },
    aiBaseUrl:    { type: 'string' },
    orgName:      { type: 'string' },
    userName:     { type: 'string' }
  }
});

module.exports = {
  save(credentials) {
    Object.entries(credentials).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') store.set(k, v);
    });
  },
  get(key)    { return store.get(key); },
  getAll()    { return store.store; },
  clear()     { store.clear(); },
  has(key)    { return store.has(key); }
};
