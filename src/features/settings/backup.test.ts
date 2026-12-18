import { describe, expect, it } from 'vitest'
import { backupReminder, backupReminderText } from './backup'

const now = new Date('2026-12-18T12:00:00Z')

describe('backupReminder', () => {
  it('내보낸 지 30일이 안 되면 안내하지 않는다', () => {
    expect(
      backupReminder(
        { lastExportAt: '2026-11-19T13:00:00Z', createdAt: '2026-01-01T00:00:00Z' },
        now,
      ),
    ).toBeNull()
  })

  it('내보낸 지 30일이 지나면 지난 날수를 알려 준다', () => {
    const r = backupReminder(
      { lastExportAt: '2026-11-18T12:00:00Z', createdAt: '2026-01-01T00:00:00Z' },
      now,
    )
    expect(r).toEqual({ kind: 'old', days: 30 })
    expect(backupReminderText(r!)).toBe('마지막으로 데이터를 내보낸 지 30일이 지났어요.')
  })

  it('내보낸 적이 없으면 처음 쓴 날부터 30일이 지났을 때만 안내한다', () => {
    expect(
      backupReminder({ lastExportAt: null, createdAt: '2026-12-01T00:00:00Z' }, now),
    ).toBeNull()
    const r = backupReminder({ lastExportAt: null, createdAt: '2026-10-01T00:00:00Z' }, now)
    expect(r).toEqual({ kind: 'never' })
    expect(backupReminderText(r!)).toBe('아직 데이터를 한 번도 내보내지 않았어요.')
  })

  it('날짜를 읽을 수 없으면 안내하지 않는다', () => {
    expect(backupReminder({ lastExportAt: null, createdAt: '' }, now)).toBeNull()
  })
})
