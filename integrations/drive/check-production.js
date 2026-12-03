// Read-only connectivity check. Never prints task contents, credentials, or tokens.
import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { DriveStore } from '../../packages/core/drive-store.js';
import { DriveTokenProvider } from './token-provider.js';

const fileId = process.env.TASKHUB_DRIVE_FILE_ID;
if (!fileId) throw new Error('TASKHUB_DRIVE_FILE_ID is required');
const profile = join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'TaskHub', 'production');
const credentialsFile = resolve(process.env.TASKHUB_DRIVE_CREDENTIALS_FILE ?? join(profile, 'oauth-client.json'));
const stateFile = resolve(process.env.TASKHUB_DRIVE_STATE_FILE ?? join(profile, 'oauth-state.json'));
const backupDir = resolve(process.env.TASKHUB_DRIVE_BACKUP_DIR ?? join(profile, 'backups'));
const tokenProvider = new DriveTokenProvider({ credentialsFile, stateFile, account: 'personal' });
const store = new DriveStore({ fileId, tokenProvider, backupDir });
try {
  const { document, version } = await store.readVersioned();
  console.log(JSON.stringify({ ok: true, taskCount: document.tasks.length,
    storeRevision: document.storeRevision, driveVersion: version }));
} catch (error) {
  if (error.code !== 'FORBIDDEN') throw error;
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,version,mimeType,trashed`, {
    headers: { authorization: `Bearer ${await tokenProvider.token()}` }, signal: AbortSignal.timeout(15000)
  });
  let reasons = [];
  let category = 'unknown';
  try {
    const body = await response.json();
    reasons = [
      ...(body.error?.errors ?? []).map(entry => entry.reason),
      ...(body.error?.details ?? []).map(entry => entry.reason)
    ].filter(value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(value));
    const detail = `${reasons.join(' ')} ${body.error?.message ?? ''}`.toLowerCase();
    if (/accessnotconfigured|api has not been used|api is disabled/.test(detail)) category = 'api-not-enabled';
    else if (/appnotauthorizedtofile|not granted the app|open the file with this app/.test(detail)) category = 'app-file-access';
    else if (/insufficientfilepermissions|does not have sufficient permissions/.test(detail)) category = 'file-permission';
    else if (/insufficientpermissions|insufficient authentication scopes/.test(detail)) category = 'oauth-scope';
    else if (/ratelimitexceeded|quotaexceeded|quota exceeded/.test(detail)) category = 'quota';
  } catch {}
  console.error(JSON.stringify({ ok: false, httpStatus: response.status, reasons, category }));
  process.exitCode = 1;
}
