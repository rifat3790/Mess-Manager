'use client';

import { type FormEvent, useState } from 'react';
import { Ban, Check, CirclePlay, Crown, MessageSquareText, ReceiptText, Send, X } from 'lucide-react';
import { broadcast, setMessStatus, setUserRole } from '@/app/actions/adminActions';
import { approveSubscription, grantSubscription, rejectSubscription } from '@/app/actions/subscriptionActions';
import { SupportThread } from '@/components/SupportThread';
import {
  Avatar, Badge, Button, Card, CardHeader, Confirm, type Confirmation, Count, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader,
  PageSkeleton, Progress, SearchInput, Segments, Select, Textarea,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { PLANS } from '@/lib/config';
import { useAct, useData } from '@/lib/data';
import { formatAgo, formatDate } from '@/lib/dates';
import { bn, bytes, money, ROLE_LABEL } from '@/lib/format';
import type { AdminData, AdminMess, Role, SubscriptionRequest } from '@/lib/types';

type Tab = 'overview' | 'payments' | 'messes' | 'users' | 'broadcast';
const ROLES = ['Super Admin', 'Manager', 'Member', 'Pending'] as const;
const REASONS = ['এই TrxID দিয়ে কোনো পেমেন্ট পাওয়া যায়নি।', 'টাকার পরিমাণ মেলেনি।', 'প্রেরক নম্বর মেলেনি।'];
const has = (term: string, ...values: (string | null | undefined)[]) => values.join(' ').toLowerCase().includes(term.trim().toLowerCase());

export default function AdminConsole() {
  const { data, error, mutate } = useData('admin', 20_000);
  const [tab, setTab] = useState<Tab>('overview');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  const pending = data.requests.filter((request) => request.status === 'Pending').length;

  return (
    <>
      <PageHeader title="অ্যাডমিন প্যানেল" hint="সব মেস, ইউজার আর পেমেন্ট" />
      <Segments
        className="mb-4" label="বিভাগ" value={tab} onChange={setTab}
        options={[
          { value: 'overview', label: 'সারসংক্ষেপ' }, { value: 'payments', label: pending ? `পেমেন্ট (${bn(pending)})` : 'পেমেন্ট' },
          { value: 'messes', label: 'মেস' }, { value: 'users', label: 'ইউজার' }, { value: 'broadcast', label: 'নোটিশ' },
        ]}
      />
      <div key={tab} className="animate-enter">
        {tab === 'overview' && <Overview data={data} onOpen={setTab} pending={pending} />}
        {tab === 'payments' && <Payments requests={data.requests} />}
        {tab === 'messes' && <Messes messes={data.messes} />}
        {tab === 'users' && <Users data={data} />}
        {tab === 'broadcast' && <Broadcast messes={data.messes} />}
      </div>
    </>
  );
}

function Overview({ data, pending, onOpen }: { data: AdminData; pending: number; onOpen: (tab: Tab) => void }) {
  const { totals, db } = data;
  const used = db.storageSize + db.indexSize;
  const limit = 512 * 1024 * 1024;
  const stats = [
    { label: 'মেস', value: totals.messes, note: `${bn(data.messes.filter((mess) => mess.subscribed).length)}টির সাবস্ক্রিপশন সচল`, format: (v: number) => bn(v) },
    { label: 'ইউজার', value: totals.users, note: `${bn(data.users.filter((user) => user.role === 'Pending').length)} জন এখনো মেসে নেই`, format: (v: number) => bn(v) },
    { label: 'সব মেসের জমা', value: totals.deposits, note: `খরচ ${money(totals.expenses)}`, format: (v: number) => money(v) },
    { label: 'সব মেসের মিল', value: totals.meals, note: 'রাখা মাসগুলোর হিসাবে', format: (v: number) => bn(v, 1) },
  ];
  const roles = ROLES.map((role) => ({ role, count: data.users.filter((user) => user.role === role).length }));
  return (
    <div className="space-y-4">
      {pending > 0 && (
        <button type="button" onClick={() => onOpen('payments')} className="flex w-full items-center gap-3 rounded-card bg-gold-50 p-4 text-left font-medium text-gold-700 transition hover:brightness-98 active:scale-[0.99]">
          <ReceiptText className="size-5" aria-hidden /> {bn(pending)}টি পেমেন্ট যাচাইয়ের অপেক্ষায়
        </button>
      )}
      <Card className="overflow-hidden">
        <dl className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
          {stats.map((item) => (
            <div key={item.label} className="bg-surface p-4 sm:p-5">
              <dt className="text-[15px] text-muted">{item.label}</dt>
              <dd className="text-2xl font-semibold text-ink tabular-nums sm:text-3xl"><Count value={item.value} format={item.format} /></dd>
              <dd className="text-sm text-muted">{item.note}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 text-base">ইউজারের ধরন</h2>
          <dl className="space-y-3">
            {roles.map(({ role, count }) => (
              <div key={role}>
                <div className="mb-1 flex justify-between"><dt>{ROLE_LABEL[role]}</dt><dd className="font-semibold text-ink">{bn(count)}</dd></div>
                <Progress value={(count / Math.max(1, totals.users)) * 100} tone={role === 'Pending' ? 'gold' : 'brand'} />
              </div>
            ))}
          </dl>
        </Card>
        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 text-base">ডাটাবেজ</h2>
          <p className="mb-1 flex justify-between"><span>{bytes(limit)}-এর মধ্যে ব্যবহার</span><b className="font-semibold text-ink">{bytes(used)}</b></p>
          <Progress value={(used / limit) * 100} tone={used / limit > 0.85 ? 'danger' : 'brand'} />
          <dl className="mt-4 divide-y divide-line">
            {[['তথ্য', bytes(db.dataSize)], ['ইনডেক্স', bytes(db.indexSize)], ['রেকর্ড', bn(db.objects)], ['কালেকশন', bn(db.collections)]].map(([label, value]) => (
              <div key={label} className="flex justify-between py-2"><dt>{label}</dt><dd className="font-semibold text-ink">{value}</dd></div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  );
}

const STATUS = {
  Pending: { tone: 'gold', label: 'যাচাই বাকি' },
  Approved: { tone: 'brand', label: 'মঞ্জুর' },
  Rejected: { tone: 'danger', label: 'বাতিল' },
} as const;

function Payments({ requests }: { requests: SubscriptionRequest[] }) {
  const [filter, setFilter] = useState<'Pending' | 'all'>(() => (requests.some((request) => request.status === 'Pending') ? 'Pending' : 'all'));
  const [months, setMonths] = useState<Record<string, number>>({});
  const [thread, setThread] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<{ request: SubscriptionRequest; reason: string } | null>(null);
  const { act, busy } = useAct();
  const shown = requests.filter((request) => filter === 'all' || request.status === 'Pending');
  const open = requests.find((request) => request._id === thread);

  const reject = async (event: FormEvent) => {
    event.preventDefault();
    if (rejecting && (await act('reject', () => rejectSubscription(rejecting.request._id, rejecting.reason), 'পেমেন্ট বাতিল হয়েছে'))) setRejecting(null);
  };

  return (
    <Card>
      <CardHeader title="সাবস্ক্রিপশন পেমেন্ট" hint="মঞ্জুরের আগে TrxID মিলিয়ে নিন">
        <Segments label="কোনগুলো" value={filter} onChange={setFilter} options={[{ value: 'Pending', label: 'যাচাই বাকি' }, { value: 'all', label: 'সব' }]} />
      </CardHeader>
      {shown.length === 0 && <Empty icon={ReceiptText} title={filter === 'Pending' ? 'সব পেমেন্ট যাচাই করা হয়েছে' : 'এখনো কোনো পেমেন্ট নেই'} />}
      <ul className="divide-y divide-line">
        {shown.map((request) => {
          const length = months[request._id] ?? request.months;
          return (
            <li key={request._id} className="grid gap-3 px-4 py-4 sm:px-5 lg:grid-cols-[1fr_1fr_auto] lg:items-center">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{request.messId?.name ?? 'মুছে ফেলা মেস'}</span><Badge tone={STATUS[request.status].tone}>{STATUS[request.status].label}</Badge></p>
                <p className="truncate text-sm text-muted">{request.userId?.name ?? 'সাবেক ইউজার'}, {formatAgo(request.createdAt)}</p>
              </div>
              <div>
                <p><b className="font-semibold text-ink">{money(request.amount)}</b>, {bn(request.months)} মাস, {request.paymentMethod}</p>
                <p className="text-[15px] break-all">TrxID <b className="font-semibold text-ink select-all">{request.trxId}</b>, {request.senderPhone}</p>
                {request.adminNote && <p className="text-sm text-danger-700">{request.adminNote}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <IconButton icon={MessageSquareText} label="মেসেজ" onClick={() => setThread(request._id)} className={request.messages.length ? 'text-brand-700' : undefined} />
                {request.status === 'Pending' && (
                  <>
                    <Button size="sm" variant="dangerGhost" icon={X} onClick={() => setRejecting({ request, reason: REASONS[0] })}>বাতিল</Button>
                    <Select aria-label="কত মাস দেবেন" className="w-28 [&_select]:h-9" value={length} onChange={(event) => setMonths({ ...months, [request._id]: Number(event.target.value) })}>
                      {PLANS.map((plan) => <option key={plan.months} value={plan.months}>{bn(plan.months)} মাস</option>)}
                    </Select>
                    <Button size="sm" icon={Check} busy={busy === request._id} onClick={() => act(request._id, () => approveSubscription(request._id, length), `${bn(length)} মাস মঞ্জুর হয়েছে`)}>মঞ্জুর</Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Modal open={!!open} onClose={() => setThread(null)} title={open?.messId?.name ?? 'মেসেজ'}>{open && <SupportThread request={open} asAdmin />}</Modal>
      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title="পেমেন্ট বাতিল করবেন?">
        {rejecting && (
          <form onSubmit={reject} className="grid gap-4">
            <p>{rejecting.request.messId?.name}, {money(rejecting.request.amount)}, TrxID {rejecting.request.trxId}</p>
            <Field label="কারণ" hint="মেসের সদস্য এটি দেখতে পাবেন।"><Textarea required maxLength={300} value={rejecting.reason} onChange={(event) => setRejecting({ ...rejecting, reason: event.target.value })} /></Field>
            <div className="-mt-2 flex flex-wrap gap-2">
              {REASONS.map((reason) => <Button key={reason} size="sm" variant="secondary" className="h-auto py-1.5 text-left whitespace-normal" onClick={() => setRejecting({ ...rejecting, reason })}>{reason}</Button>)}
            </div>
            <Button type="submit" variant="danger" busy={busy === 'reject'}>পেমেন্ট বাতিল করুন</Button>
          </form>
        )}
      </Modal>
    </Card>
  );
}

function Messes({ messes }: { messes: AdminMess[] }) {
  const [search, setSearch] = useState('');
  const [granting, setGranting] = useState<{ mess: AdminMess; months: number } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const { act, busy } = useAct();
  const shown = messes.filter((mess) => has(search, mess.name, mess.code, mess.creator?.email));

  const askSuspend = (mess: AdminMess) =>
    setConfirm({
      title: `${mess.name} স্থগিত করবেন?`, message: `${bn(mess.memberCount)} জন সদস্য মেসে ঢুকতে পারবেন না। হিসাব মুছবে না, আবার চালু করা যাবে।`, action: 'স্থগিত করুন',
      run: () => act('status', () => setMessStatus(mess._id, 'Suspended'), 'মেস স্থগিত হয়েছে'),
    });
  const grant = async (event: FormEvent) => {
    event.preventDefault();
    if (granting && (await act('grant', () => grantSubscription(granting.mess._id, granting.months), `${bn(granting.months)} মাস দেওয়া হয়েছে`))) setGranting(null);
  };

  return (
    <Card>
      <CardHeader title={`সব মেস (${bn(messes.length)})`}><SearchInput placeholder="নাম, কোড বা ইমেইল" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full sm:w-64" /></CardHeader>
      <ul className="divide-y divide-line">
        {shown.map((mess) => (
          <li key={mess._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1 basis-56">
              <p className="flex flex-wrap items-center gap-2"><span className="font-medium text-ink">{mess.name}</span><span className="text-sm tracking-wider text-muted">{mess.code}</span>{mess.status === 'Suspended' && <Badge tone="danger">স্থগিত</Badge>}</p>
              <p className="truncate text-sm text-muted">{bn(mess.memberCount)} জন, {mess.creator?.email ?? 'অজানা'}, {formatDate(mess.createdAt)}</p>
            </div>
            <Badge tone={mess.subscribed ? 'brand' : 'neutral'}>{mess.subscribed ? `${formatDate(mess.subscriptionExpiresAt!)} পর্যন্ত` : 'সাবস্ক্রিপশন নেই'}</Badge>
            <div className="ml-auto flex gap-1">
              <IconButton icon={Crown} label={`${mess.name}: সাবস্ক্রিপশন দিন`} onClick={() => setGranting({ mess, months: 1 })} />
              {mess.status === 'Suspended'
                ? <IconButton icon={CirclePlay} label={`${mess.name} চালু করুন`} busy={busy === mess._id} onClick={() => act(mess._id, () => setMessStatus(mess._id, 'Active'), 'মেস চালু হয়েছে')} />
                : <IconButton icon={Ban} label={`${mess.name} স্থগিত করুন`} danger onClick={() => askSuspend(mess)} />}
            </div>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <Empty icon={ReceiptText} title="কিছু মেলেনি" />}
      <Modal open={!!granting} onClose={() => setGranting(null)} title={granting ? `${granting.mess.name}: সাবস্ক্রিপশন দিন` : ''}>
        {granting && (
          <form onSubmit={grant} className="grid gap-4">
            <Field label="কত মাস" hint="মেয়াদ বাকি থাকলে তার সাথে যোগ হবে।">
              <Select value={granting.months} onChange={(event) => setGranting({ ...granting, months: Number(event.target.value) })}>
                {PLANS.map((plan) => <option key={plan.months} value={plan.months}>{bn(plan.months)} মাস</option>)}
              </Select>
            </Field>
            <Button type="submit" busy={busy === 'grant'}>{bn(granting.months)} মাস দিন</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </Card>
  );
}

function Users({ data }: { data: AdminData }) {
  const me = useMe();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const { act } = useAct();
  const shown = data.users.filter((user) => (role === 'all' || user.role === role) && has(search, user.name, user.email, user.messName));

  return (
    <Card>
      <CardHeader title={`সব ইউজার (${bn(shown.length)})`}>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <SearchInput placeholder="নাম, ইমেইল বা মেস" value={search} onChange={(event) => setSearch(event.target.value)} className="flex-1 basis-44" />
          <Select aria-label="ধরন" className="w-40" value={role} onChange={(event) => setRole(event.target.value as Role | 'all')}>
            <option value="all">সব ধরন</option>{ROLES.map((item) => <option key={item} value={item}>{ROLE_LABEL[item]}</option>)}
          </Select>
        </div>
      </CardHeader>
      <ul className="divide-y divide-line">
        {shown.map((user) => (
          <li key={user._id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
            <Avatar name={user.name} />
            <div className="min-w-0 flex-1 basis-52"><p className="truncate font-medium text-ink">{user.name}</p><p className="truncate text-sm text-muted">{user.email}, {user.messName ?? 'মেস নেই'}</p></div>
            {user._id === me._id ? <Badge tone="brand">আপনি</Badge> : (
              <Select
                aria-label={`${user.name}: ধরন`} className="w-40" value={user.role}
                onChange={(event) => {
                  const next = event.target.value as Role;
                  setConfirm({
                    title: `${user.name}-কে ${ROLE_LABEL[next]} করবেন?`, message: next === 'Super Admin' ? 'তিনি সব মেস, ইউজার আর পেমেন্ট নিয়ন্ত্রণ করতে পারবেন।' : `এখন আছেন ${ROLE_LABEL[user.role]}।`, action: 'ধরন বদলান',
                    run: () => act('role', () => setUserRole(user._id, next), 'ধরন বদলানো হয়েছে'),
                  });
                }}
              >
                {ROLES.map((item) => <option key={item} value={item}>{ROLE_LABEL[item]}</option>)}
              </Select>
            )}
          </li>
        ))}
      </ul>
      {shown.length === 0 && <Empty icon={ReceiptText} title="কিছু মেলেনি" />}
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </Card>
  );
}

function Broadcast({ messes }: { messes: AdminMess[] }) {
  const [draft, setDraft] = useState({ title: '', message: '', target: '' });
  const { act, busy } = useAct();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('send', () => broadcast(draft.title, draft.message, draft.target || undefined), 'নোটিশ পাঠানো হয়েছে')) setDraft({ title: '', message: '', target: '' });
  };
  return (
    <Card className="max-w-2xl p-4 sm:p-6">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="কাকে পাঠাবেন">
          <Select value={draft.target} onChange={(event) => setDraft({ ...draft, target: event.target.value })}>
            <option value="">সব মেস ({bn(messes.length)}টি)</option>{messes.map((mess) => <option key={mess._id} value={mess._id}>{mess.name} ({mess.code})</option>)}
          </Select>
        </Field>
        <Field label="শিরোনাম"><Input required maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></Field>
        <Field label="বার্তা" hint="সদস্যদের নোটিফিকেশনে দেখা যাবে।"><Textarea required maxLength={1000} rows={5} value={draft.message} onChange={(event) => setDraft({ ...draft, message: event.target.value })} /></Field>
        <Button type="submit" icon={Send} busy={busy === 'send'}>নোটিশ পাঠান</Button>
      </form>
    </Card>
  );
}
