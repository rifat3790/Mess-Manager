import {
  Archive, BookOpenText, CalendarRange, ClipboardList, Crown, House, type LucideIcon, MessagesSquare,
  Megaphone, Settings, ShieldCheck, ShoppingBasket, UsersRound, UtensilsCrossed, Wallet, WalletCards,
} from 'lucide-react';
import { can, isManager } from '@/lib/format';
import type { Me } from '@/lib/types';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}
export interface NavGroup {
  title?: string;
  items: NavItem[];
}

const home: NavItem = { href: '/', label: 'হোম', icon: House };
const chat: NavItem = { href: '/chat', label: 'চ্যাট', icon: MessagesSquare };
const bazaar: NavItem = { href: '/bazaar', label: 'বাজারের তারিখ', icon: ShoppingBasket };
const meal: NavItem = { href: '/meal', label: 'মিল', icon: UtensilsCrossed };
const report: NavItem = { href: '/report/single', label: 'চলমান মাস', icon: ClipboardList };
const ledger: NavItem = { href: '/ledger', label: 'খতিয়ান', icon: BookOpenText };

/** Only pages this person can actually use. */
export function navFor(me: Me): NavGroup[] {
  if (me.role === 'Super Admin') {
    return [{ items: [{ href: '/', label: 'অ্যাডমিন প্যানেল', icon: ShieldCheck }] }];
  }
  const manager = isManager(me);
  const tabs = me.mess?.visibleTabs;
  const when = (show: boolean | undefined, item: NavItem) => (show === false || show === undefined ? [] : [item]);

  return [
    {
      items: [
        home,
        ...when(can(me, 'canManageMeals'), meal),
        ...when(can(me, 'canManageExpenses'), { href: '/expense', label: 'খরচ', icon: WalletCards }),
        ...when(can(me, 'canManageDeposits'), { href: '/deposit', label: 'টাকা জমা', icon: Wallet }),
        bazaar,
      ],
    },
    {
      title: 'হিসাব',
      items: [
        ...when(manager || tabs?.ledger !== false, ledger),
        ...when(manager || tabs?.history !== false, report),
        ...when(manager || tabs?.history !== false, { href: '/report/all', label: 'আগের মাসগুলো', icon: Archive }),
      ],
    },
    {
      title: 'মেস',
      items: [
        { href: '/notice', label: 'নোটিশ বোর্ড', icon: Megaphone },
        chat,
        { href: '/members', label: 'সদস্য', icon: UsersRound },
        ...when(manager, { href: '/month/manage', label: 'মাস', icon: CalendarRange }),
        { href: '/subscription', label: 'সাবস্ক্রিপশন', icon: Crown },
        ...when(manager, { href: '/settings', label: 'সেটিংস', icon: Settings }),
      ],
    },
  ].filter((group) => group.items.length > 0);
}

/** The four tabs in the phone's bottom bar. The rest is under "More". */
export function tabsFor(me: Me): NavItem[] {
  if (me.role === 'Super Admin') return [];
  const second = can(me, 'canManageMeals') ? meal : { ...bazaar, label: 'বাজার' };
  const third = isManager(me) || me.mess?.visibleTabs.ledger !== false ? ledger : { href: '/notice', label: 'নোটিশ', icon: Megaphone };
  return [home, second, third, chat];
}
