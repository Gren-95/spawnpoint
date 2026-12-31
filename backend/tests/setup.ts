import fs from 'fs';
import os from 'os';
import path from 'path';

// The config reads DATA_DIR once on import, so it must point at a throwaway folder before any test loads it.
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-test-'));
