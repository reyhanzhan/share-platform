import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(__dirname, '..', '..');
export const SERVER_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(SERVER_DIR, 'data');
export const WEB_DIST = path.join(ROOT, 'web', 'dist');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const HTTP_PORT = Number(process.env.PORT || 4000);
export const DB_FILE = process.env.SHARE_HUB_DB || path.join(DATA_DIR, 'sharehub.db');
