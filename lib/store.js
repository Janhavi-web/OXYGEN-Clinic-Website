const fs = require('fs');
const path = require('path');
const { createInitialStore } = require('./seed');

const LOCAL_DATA_DIR = path.join(__dirname, '..', 'data');
const LOCAL_STORE_PATH = path.join(LOCAL_DATA_DIR, 'store.json');
const TMP_STORE_PATH = path.join('/tmp', 'oxygen-store.json');

let memoryStore = null;

function resolveStorePath() {
  if (process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return TMP_STORE_PATH;
  }
  return LOCAL_STORE_PATH;
}

function ensureStore() {
  const targetPath = resolveStorePath();
  const dir = path.dirname(targetPath);
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(targetPath)) {
      fs.writeFileSync(targetPath, JSON.stringify(createInitialStore(), null, 2), 'utf8');
    }
    return targetPath;
  } catch {
    if (!memoryStore) {
      memoryStore = createInitialStore();
    }
    return null;
  }
}

function readStore() {
  const targetPath = ensureStore();
  if (!targetPath) {
    return JSON.parse(JSON.stringify(memoryStore));
  }
  try {
    const raw = fs.readFileSync(targetPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.contactMessages) parsed.contactMessages = [];
    if (!parsed.clinic.email) {
      const seed = createInitialStore();
      parsed.clinic = { ...seed.clinic, ...parsed.clinic };
    }
    return parsed;
  } catch {
    const fresh = createInitialStore();
    writeStore(fresh);
    return fresh;
  }
}

function writeStore(store, onWrite) {
  const targetPath = ensureStore();
  memoryStore = JSON.parse(JSON.stringify(store));
  if (targetPath) {
    fs.writeFileSync(targetPath, JSON.stringify(store, null, 2), 'utf8');
  }
  if (typeof onWrite === 'function') {
    onWrite();
  }
}

module.exports = {
  readStore,
  writeStore,
};
