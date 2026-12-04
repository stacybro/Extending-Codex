// Prepare a new Drive JSON file locally. This command never uploads or changes the source file.
import { readFile, open, mkdir, rm } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateDocument } from '../../packages/core/validation.js';

const [source, output] = process.argv.slice(2);
if (!source || !output || process.argv.length !== 4) {
  console.error('Usage: node integrations/drive/prepare-production.js <local-tasks.json|empty> <absolute-output.json>');
  process.exit(2);
}
if (!isAbsolute(output)) throw new Error('Output must be an absolute path outside the repository.');
const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const outputPath = resolve(output);
const inside = relative(repositoryRoot, outputPath);
if (inside !== '..' && !inside.startsWith('..' + sep) && !isAbsolute(inside))
  throw new Error('Production task data must be written outside the repository.');

const document = source === 'empty'
  ? { version: 3, storeRevision: 0, tasks: [], operations: {} }
  : validateDocument(JSON.parse(await readFile(resolve(source), 'utf8')));
validateDocument(document);
await mkdir(dirname(outputPath), { recursive: true });
let handle;
try {
  handle = await open(outputPath, 'wx', 0o600);
  await handle.writeFile(JSON.stringify(document, null, 2) + '\n');
  await handle.sync();
} catch (error) {
  if (handle) {
    await handle.close();
    handle = undefined;
    await rm(outputPath, { force: true });
  }
  throw error;
} finally {
  await handle?.close();
}
console.log(`Prepared version ${document.version} TaskHub data with ${document.tasks.length} task(s) at ${outputPath}. No Drive file was changed.`);
