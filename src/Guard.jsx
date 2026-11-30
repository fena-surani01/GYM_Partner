import { useApp } from './lib/app'
import NotFound from './pages/NotFound'

// Route-level module guard. The database applies the same rule (RLS), so typing a URL never reveals data.
export default function Guard({ m, portal, children }) {
  const { canSee } = useApp()
  return canSee(m, portal) ? children : <NotFound />
}

