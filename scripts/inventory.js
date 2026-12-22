import fs from 'fs';
import path from 'path';

const CATCH2 = 'catch2: ';

/**
 * @typedef {object} NewTests The tests a case can be carried over to.
 * @property {Set<string>} api Every API-suite test, as `<file under api-tests/> > <name>`.
 * @property {Set<string>} [catch2] Every Catch2 test's name; without them, Catch2 names aren't checked.
 */

/**
 * The inventory file for an old test file.
 * @param {string} dir The inventory folder.
 * @param {string} oldFile The old test file's path under `backend/src/`.
 * @returns {string} Its path, from the working directory.
 */
function inventoryFile(dir, oldFile) {
  return path.relative(process.cwd(), path.join(dir, oldFile.replace(/\.test\.ts$/, '.json')));
}

/**
 * Reads the inventory files in a folder, by the old test file each one is for.
 * @param {string} dir The inventory folder.
 * @returns {Map<string, Record<string, unknown>>} Each old test file's path under `backend/src/`, and its entries.
 */
function readInventories(dir) {
  const inventories = new Map();
  for (const file of fs.readdirSync(dir, { recursive: true })) {
    if (!file.endsWith('.json') || file === 'snapshot.json') continue;
    const oldFile = file.replace(/\.json$/, '.test.ts');
    inventories.set(oldFile, JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8')));
  }
  return inventories;
}

/**
 * Whether a test a case names exists.
 * @param {string} test The test: `<file under api-tests/> > <name>`, or `catch2: <name>`.
 * @param {NewTests} tests The tests there are.
 * @returns {boolean} False if it's missing from its list.
 */
function testExists(test, tests) {
  if (!test.startsWith(CATCH2)) return tests.api.has(test);
  return !tests.catch2 || tests.catch2.has(test.slice(CATCH2.length));
}

/**
 * The problems with the entry of a case that isn't pending.
 * @param {string} name The case.
 * @param {unknown} entry Its entry, if it has one.
 * @param {NewTests} tests The tests there are.
 * @returns {string[]} The problems.
 */
function entryProblems(name, entry, tests) {
  if (entry === undefined) return [`"${name}" has no entry`];
  if (typeof entry === 'string' && /^dropped: \S/.test(entry)) return [];
  if (!Array.isArray(entry) || entry.length === 0 || !entry.every((test) => typeof test === 'string')) {
    return [`"${name}" is not a list of tests, "dropped: <reason>" or "pending"`];
  }
  return entry.filter((test) => !testExists(test, tests)).map((test) => `"${name}" names ${test}, which does not exist`);
}

/**
 * Checks one inventory file: each case's entry, and each entry for no case.
 * @param {string} label The inventory file's path, to start each line with.
 * @param {string[]} cases The old test file's cases, from the snapshot.
 * @param {Record<string, unknown>} entries The inventory file's entries.
 * @param {NewTests} tests The tests there are.
 * @param {InventoryCheck} check Where to add its gaps and pending cases.
 */
function checkFile(label, cases, entries, tests, check) {
  for (const name of cases) {
    if (entries[name] === 'pending') check.notCarriedOver.push(`${label}: "${name}" is pending`);
    else check.gaps.push(...entryProblems(name, entries[name], tests).map((problem) => `${label}: ${problem}`));
  }
  for (const name of Object.keys(entries)) {
    if (!cases.includes(name)) check.gaps.push(`${label}: "${name}" is not a case of the old test file`);
  }
}

/**
 * @typedef {object} InventoryCheck
 * @property {string[]} gaps Each gap, which fails the check.
 * @property {string[]} notCarriedOver Each inventory file not written yet and each pending case,
 * which fail it only in strict mode.
 */

/**
 * Checks an inventory folder's files against its snapshot of the old test cases.
 * @param {string} dir The inventory folder, holding `snapshot.json` and one file per old test file.
 * @param {NewTests} tests The tests there are.
 * @returns {InventoryCheck} What it found.
 */
export function checkInventory(dir, tests) {
  const snapshot = JSON.parse(fs.readFileSync(path.join(dir, 'snapshot.json'), 'utf-8'));
  const inventories = readInventories(dir);
  const check = { gaps: [], notCarriedOver: [] };
  for (const [oldFile, cases] of Object.entries(snapshot)) {
    const entries = inventories.get(oldFile);
    if (entries) checkFile(inventoryFile(dir, oldFile), cases, entries, tests, check);
    else check.notCarriedOver.push(`${inventoryFile(dir, oldFile)}: not written yet`);
  }
  for (const oldFile of inventories.keys()) {
    if (!(oldFile in snapshot)) check.gaps.push(`${inventoryFile(dir, oldFile)}: no old test file ${oldFile} in the snapshot`);
  }
  return check;
}
