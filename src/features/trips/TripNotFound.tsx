import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'

/** 지워졌거나 주소가 틀린 여행 */
export function TripNotFound() {
  return (
    <>
      <PageHeader crumb="책장" title="여행을 찾을 수 없어요" />
      <p className={ui.notice}>지워졌거나 주소가 바뀐 여행이에요.</p>
      <Link to="/" className={ui.btnPrimary} style={{ alignSelf: 'flex-start' }}>
        책장으로 가기
      </Link>
    </>
  )
}
