// Builds the single-file game page (Skyhawk.html) from the project root, then copies it into desktop/app.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const py = process.platform === 'win32' ? 'python' : 'python3';

const run = spawnSync(py, ['tools/portable.py'], { cwd: root, stdio: 'inherit' });
if (run.status !== 0) { console.error('portable.py failed'); process.exit(run.status ?? 1); }

fs.mkdirSync(path.join(here, 'app'), { recursive: true });
fs.copyFileSync(path.join(root, 'Skyhawk.html'), path.join(here, 'app', 'Skyhawk.html'));
console.log('Built desktop/app/Skyhawk.html');
