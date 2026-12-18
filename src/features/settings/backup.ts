/** 백업 알림: 마지막 JSON 내보내기에서 이만큼 지나면 책장에 안내합니다 */
export const BACKUP_REMIND_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

export interface BackupInfo {
  /** 마지막으로 JSON을 내려받은 때 (없으면 아직 안 함) */
  lastExportAt: string | null
  /** 설정 행을 만든 때 = 이 앱을 처음 쓴 때 */
  createdAt: string
}

export type BackupReminder = { kind: 'never' } | { kind: 'old'; days: number }

/**
 * 책장에 백업 안내를 띄울지 정합니다.
 * - 내보낸 적이 있으면 그날부터 30일이 지났을 때
 * - 내보낸 적이 없으면 앱을 처음 쓴 날부터 30일이 지났을 때 (갓 가입한 사람을 귀찮게 하지 않도록)
 */
export function backupReminder(info: BackupInfo, now = new Date()): BackupReminder | null {
  const base = Date.parse(info.lastExportAt ?? info.createdAt)
  if (Number.isNaN(base)) return null
  const days = Math.floor((now.getTime() - base) / DAY_MS)
  if (days < BACKUP_REMIND_DAYS) return null
  return info.lastExportAt ? { kind: 'old', days } : { kind: 'never' }
}

export function backupReminderText(r: BackupReminder): string {
  return r.kind === 'never'
    ? '아직 데이터를 한 번도 내보내지 않았어요.'
    : `마지막으로 데이터를 내보낸 지 ${r.days}일이 지났어요.`
}
