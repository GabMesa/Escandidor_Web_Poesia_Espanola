import { TRASH_RETENTION_DAYS } from '../../trash-policy.js';

export function buildSyncStatus(userId, libraryRevisionRow, trashSettingsRow, expiredTrashRow) {
  const changeCursor = Number(libraryRevisionRow?.revision ?? 0);
  const autoCleanup = trashSettingsRow?.auto_cleanup !== 0;
  const hasExpiredTrash = autoCleanup && Boolean(expiredTrashRow?.has_expired);
  const revision = hasExpiredTrash
    ? `${userId}:${changeCursor}:expire:${new Date().toISOString().slice(0, 10)}`
    : `${userId}:${changeCursor}`;
  return { revision, changeCursor, autoCleanup };
}

export function syncRevisionQueries(db, userId) {
  const retentionModifier = `-${TRASH_RETENTION_DAYS} days`;
  return [
    db.prepare('SELECT revision FROM library_revisions WHERE user_id=?').bind(userId),
    db.prepare('SELECT auto_cleanup FROM user_trash_settings WHERE user_id=?').bind(userId),
    db.prepare(
      `SELECT 1 AS has_expired FROM deleted_poems
       WHERE user_id=? AND versions_json <> '[]' AND datetime(deleted_at) <= datetime('now', ?)
       LIMIT 1`
    ).bind(userId, retentionModifier),
  ];
}

export async function getSyncStatus(db, userId) {
  const [rev, settings, expired] = await db.batch(syncRevisionQueries(db, userId));
  return buildSyncStatus(userId, rev.results[0], settings.results[0], expired.results[0]);
}
