import { createRoot } from 'react-dom/client';
import { Claim } from '@/screens/Claim';
import { MySeat } from '@/screens/MySeat';
import { Plan } from '@/screens/Plan';
import { Seats } from '@/screens/Seats';
import { Money } from '@/screens/admin/Money';
import { SeatsAdmin } from '@/screens/admin/SeatsAdmin';
import { Students } from '@/screens/admin/Students';
import { Today } from '@/screens/admin/Today';
import { Shell } from '@/ui/Shell';
import { usePathname } from './shims/navigation';
import Pricing from '@/app/pricing/page';
import Rules from '@/app/rules/page';
import Contact from '@/app/contact/page';
import Terms from '@/app/terms/page';
import Privacy from '@/app/privacy/page';
const PAGES: Record<string, () => React.ReactNode> = { '/my-seat': MySeat, '/plan': Plan, '/pricing': Pricing, '/rules': Rules, '/contact': Contact, '/terms': Terms, '/privacy': Privacy, '/admin': Today, '/admin/seats': SeatsAdmin, '/admin/students': Students, '/admin/money': Money };
function Pages() { const p = usePathname(), Page = p.startsWith('/s/') ? Claim : (PAGES[p] ?? Seats); return <Page key={p} />; }
createRoot(document.getElementById('app')!).render(<Shell><Pages /></Shell>);
