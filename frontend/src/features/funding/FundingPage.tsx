import { NavLink, Route, Routes, useMatch } from 'react-router-dom'
import { HandHeart, LogOut, Users } from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { cx } from '../../components/ui/cx'
import { StudentSignIn } from '../content/StudentSignIn'
import { clearStudentSession, useStudentSession } from '../content/session'
import { DonationResultPage } from './DonationResultPage'
import { FundingPool, MyFundingRequests } from './FundingScreens'

const tabClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[0.625rem] px-3.5 text-sm font-semibold transition-[background-color,color,box-shadow] duration-150 sm:px-4 [&>svg]:size-4',
    isActive ? 'bg-card text-ink shadow-elev-1 ring-1 ring-line' : 'text-muted hover:bg-card/60 hover:text-ink',
  )

function FundingNav() {
  return (
    <nav aria-label="Askıda bilet menüsü" className="mb-8 flex flex-wrap items-center gap-3 sm:mb-10">
      <div className="flex max-w-full gap-1 overflow-x-auto rounded-control bg-subtle p-1 ring-1 ring-inset ring-line">
        <NavLink to="/askida-bilet" end className={tabClass}><Users aria-hidden="true" />Havuz</NavLink>
        <NavLink to="/askida-bilet/taleplerim" className={tabClass}><HandHeart aria-hidden="true" />Taleplerim</NavLink>
      </div>
      <Button variant="ghost" className="sm:ml-auto" onClick={clearStudentSession}><LogOut aria-hidden="true" />Çıkış yap</Button>
    </nav>
  )
}

// Askıda bilet section (WBS-12.2, WBS-13.2): the anonymous request pool, the student's own requests
// and the donor's payment result page.
export function FundingPage() {
  const session = useStudentSession()
  // The donor's result page also opens without login: the login may expire while the donor is on the payment page.
  const donationResult = useMatch('/askida-bilet/odeme/sonuc')
  return (
    <PageLayout title="Askıda bilet" description="Bir öğrencinin yolculuğuna anonim olarak destek ol. Dayanışma yola çıksın.">
      {!session ? (
        donationResult ? <DonationResultPage /> : <StudentSignIn />
      ) : (
        <>
          <FundingNav />
          <Routes>
            <Route index element={<FundingPool />} />
            <Route path="taleplerim" element={<MyFundingRequests />} />
            <Route path="odeme/sonuc" element={<DonationResultPage />} />
            <Route path="*" element={<Alert variant="error" title="Sayfa bulunamadı" />} />
          </Routes>
        </>
      )}
    </PageLayout>
  )
}
