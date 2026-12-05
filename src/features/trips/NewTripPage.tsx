import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { today } from '../../lib/dates'
import { createTrip, tripKeys } from './api'
import { TripForm } from './TripForm'
import { emptyTripForm } from './tripRules'

/** 새 여행 (/trips/new). 만들면 표지 화면으로 갑니다. */
export function NewTripPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return (
    <>
      <PageHeader crumb="책장" title="새 여행 수첩" />
      <TripForm
        initial={emptyTripForm(today())}
        submitLabel="수첩 만들기"
        busyLabel="만드는 중…"
        onSubmit={async (values) => {
          const trip = await createTrip(values)
          await queryClient.invalidateQueries({ queryKey: tripKeys.shelf })
          navigate(`/trips/${trip.id}`)
        }}
      />
    </>
  )
}
