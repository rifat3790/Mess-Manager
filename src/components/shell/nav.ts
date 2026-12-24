import {
  Archive, BookOpenText, Headset, Building2, CalendarRange, ChartColumn, ChartNoAxesCombined, ClipboardList, Crown, Database, History, House,
  type LucideIcon, Megaphone, MessagesSquare, ReceiptText, Settings, ShoppingBasket, SlidersHorizontal, UserRound, UsersRound,
  UtensilsCrossed, Vote, Wallet, WalletCards,
} from 'lucide-react';
import { can, isManager } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Me } from '@/lib/types';

export interface NavItem { href: string; label: string; icon: LucideIcon }
export interface NavGroup { title?: string; items: NavItem[] }

const when = (show: boolean, ...items: NavItem[]) => (show ? items : []);

function adminNav(): NavGroup[] {
  return [
    {
      items: [
        { href: '/', label: t`Overview`, icon: House },
        { href: '/admin/analytics', label: t`Analytics`, icon: ChartNoAxesCombined },
      ],
    },
    {
      title: t`Manage`,
      items: [
        { href: '/admin/payments', label: t`Payments`, icon: ReceiptText },
        { href: '/admin/subscriptions', label: t`Subscriptions`, icon: Crown },
        { href: '/admin/support', label: t`Support`, icon: Headset },
        { href: '/admin/messes', label: t`Messes`, icon: Building2 },
        { href: '/admin/users', label: t`Users`, icon: UsersRound },
        { href: '/admin/broadcast', label: t`Send message`, icon: Megaphone },
      ],
    },
    {
      title: t`Website`,
      items: [
        { href: '/admin/settings', label: t`Settings`, icon: SlidersHorizontal },
        { href: '/admin/activity', label: t`Activity log`, icon: History },
        { href: '/admin/system', label: t`System`, icon: Database },
        { href: '/profile', label: t`My profile`, icon: UserRound },
      ],
    },
  ];
}

/** Only pages this person can actually use. */
export function navFor(me: Me): NavGroup[] {
  if (me.role === 'Super Admin') return adminNav();
  const manager = isManager(me);
  const ledger = manager || me.mess?.visibleTabs.ledger !== false;
  const history = manager || me.mess?.visibleTabs.history !== false;
  return [
    {
      items: [
        { href: '/', label: t`Home`, icon: House },
        ...when(can(me, 'canManageMeals'), { href: '/meal', label: t`Meals`, icon: UtensilsCrossed }),
        ...when(can(me, 'canManageExpenses'), { href: '/expense', label: t`Expenses`, icon: WalletCards }),
        ...when(can(me, 'canManageDeposits'), { href: '/deposit', label: t`Deposits`, icon: Wallet }),
        { href: '/bazaar', label: t`Bazaar dates`, icon: ShoppingBasket },
      ],
    },
    {
      title: t`Accounts`,
      items: [
        ...when(ledger, { href: '/ledger', label: t`Ledger`, icon: BookOpenText }),
        ...when(
          history,
          { href: '/insights', label: t`Analytics`, icon: ChartColumn },
          { href: '/report/single', label: t`This month`, icon: ClipboardList },
          { href: '/report/all', label: t`Past months`, icon: Archive },
        ),
      ],
    },
    {
      title: t`Mess`,
      items: [
        { href: '/notice', label: t`Notice board`, icon: Megaphone },
        { href: '/polls', label: t`Polls`, icon: Vote },
        { href: '/chat', label: t`Chat`, icon: MessagesSquare },
        { href: '/members', label: t`Members`, icon: UsersRound },
        ...when(manager, { href: '/month/manage', label: t`Months`, icon: CalendarRange }),
        { href: '/subscription', label: t`Subscription`, icon: Crown },
        { href: '/support', label: t`Support`, icon: Headset },
        ...when(manager, { href: '/settings', label: t`Mess settings`, icon: Settings }),
        { href: '/profile', label: t`My profile`, icon: UserRound },
      ],
    },
  ].filter((group) => group.items.length > 0);
}

/** The four tabs in the phone's bottom bar. The rest is under "More". */
export function tabsFor(me: Me): NavItem[] {
  const all = navFor(me).flatMap((group) => group.items);
  const wanted =
    me.role === 'Super Admin'
      ? ['/', '/admin/analytics', '/admin/payments', '/admin/support']
      : ['/', can(me, 'canManageMeals') ? '/meal' : '/bazaar', ['/expense', '/report/single', '/ledger', '/notice'].find((href) => all.some((item) => item.href === href))!, '/chat'];
  // Whoever may not add expenses sees them in the daily accounts of the month.
  const short: Record<string, Partial<NavItem>> = { '/bazaar': { label: t`Bazaar` }, '/notice': { label: t`Notices` }, '/report/single': { label: t`Expenses`, icon: WalletCards } };
  return wanted.flatMap((href) => all.filter((item) => item.href === href)).map((item) => ({ ...item, ...short[item.href] }));
}
