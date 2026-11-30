import { useEffect, useState } from 'react'
import { useApp } from '../../lib/app'
import { useUi } from '../../components/ui'

// Run a loader for the signed-in member. RLS limits every query to their own rows.
export function usePortal(loader, deps = []) {
  const { profile } = useApp()
  const { fail } = useUi()
  const [data, setData] = useState(null)
  const memberId = profile?.member_id
  useEffect(() => {
    if (!memberId) return setData({ unlinked: true })
    loader(memberId).then(setData).catch((e) => { fail(e); setData({}) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId, fail, ...deps])
  return data
}
