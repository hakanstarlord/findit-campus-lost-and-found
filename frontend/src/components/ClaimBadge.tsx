import type { ClaimStatus } from '../api/client'

const pill = 'text-xs font-semibold rounded-full px-2.5 py-1'

// returned: the claim is approved and the item has been handed over
export default function ClaimBadge({ status, returned }: { status: ClaimStatus; returned?: boolean }) {
  if (status === 'approved' && returned) return <span className={`${pill} bg-[#DCFCE7] text-[#15803D]`}>Returned</span>
  if (status === 'approved') return <span className={`${pill} bg-[#DCFCE7] text-[#16A34A]`}>Approved</span>
  if (status === 'rejected') return <span className={`${pill} bg-[#FEE2E2] text-[#DC2626]`}>Rejected</span>
  return <span className={`${pill} bg-[#FEF3C7] text-[#B45309]`}>Pending review</span>
}