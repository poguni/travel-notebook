import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { today } from '../../lib/dates'
import { DEFAULT_PHOTO_QUALITY } from '../../lib/photo'
import { useAuth } from '../auth/AuthContext'
import { photoQualityQuery } from '../settings/api'
import { createTrip, tripKeys } from './api'
import { applyCoverChange } from './coverPhoto'
import { TripForm } from './TripForm'
import { emptyTripForm } from './tripRules'

/** 표지 화면에 넘겨 보여 줄 안내 (표지 사진만 올리지 못했을 때) */
export interface CoverNotice {
  coverNotice?: string
}

/** 새 여행 (/trips/new). 만들면 표지 화면으로 갑니다. */
export function NewTripPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  return (
    <>
      <PageHeader crumb="책장" title="새 여행 수첩" />
      <TripForm
        initial={emptyTripForm(today())}
        submitLabel="수첩 만들기"
        busyLabel="만드는 중…"
        onSubmit={async (values, cover) => {
          const trip = await createTrip(values)
          // 여행은 이미 만들어졌으므로, 표지 사진만 실패하면 표지 화면에서 다시 올리도록 안내합니다
          let state: CoverNotice | undefined
          if (cover.kind === 'set' && user) {
            try {
              const quality = await queryClient
                .ensureQueryData(photoQualityQuery)
                .catch(() => DEFAULT_PHOTO_QUALITY)
              await applyCoverChange(user.id, trip.id, cover, quality, null)
            } catch {
              state = {
                coverNotice:
                  '수첩은 만들었지만 표지 사진은 올리지 못했어요. 여기서 다시 골라 주세요.',
              }
            }
          }
          await queryClient.invalidateQueries({ queryKey: tripKeys.shelf })
          navigate(`/trips/${trip.id}`, { state })
        }}
      />
    </>
  )
}
