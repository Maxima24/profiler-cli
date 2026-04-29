import { homedir } from 'os';
import { join } from 'path';
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'fs';

export interface Credentials {
  access_token: string;
  refresh_token: string;
  username: string;
  role: string;
  email?: string;
  avatar_url?: string;
}

const CREDS_DIR = join(homedir(), '.insighta');
const CREDS_FILE = join(CREDS_DIR, 'credentials.json');

export function saveCredentials(creds: Credentials): void {
  console.log('🔍 Saving credentials...');
  console.log('  Username:', creds.username);
  console.log('  Access token length:', creds.access_token?.length);
  console.log('  Refresh token length:', creds.refresh_token?.length);
  
  if (!existsSync(CREDS_DIR)) {
    mkdirSync(CREDS_DIR, { recursive: true });
    console.log('  Created directory:', CREDS_DIR);
  }
  
  const data = JSON.stringify(creds, null, 2);
  console.log('  Data to save:', data.substring(0, 100) + '...');
  
  writeFileSync(CREDS_FILE, data);
  
  // Verify it was saved
  const saved = readFileSync(CREDS_FILE, 'utf-8');
  console.log('  Verification - file size:', saved.length);
  console.log('✅ Credentials saved to:', CREDS_FILE);
}
export function loadCredentials(): Credentials | null {
  try {
    if (!existsSync(CREDS_FILE)) return null;
    const raw = readFileSync(CREDS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed.access_token) return null;
    return parsed as Credentials;
  } catch {
    return null;
  }
}

export function clearCredentials(): void {
  if (existsSync(CREDS_FILE)) {
    unlinkSync(CREDS_FILE);  // Delete the file completely
  }
}

export function requireAuth(): Credentials {
  const creds = loadCredentials();
  if (!creds?.access_token) {
    console.error('Not logged in. Run: insighta login');
    process.exit(1);
  }
  return creds;
}