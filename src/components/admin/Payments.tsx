'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { Check, CircleCheck, CircleDashed, CircleX, Download, MessageSquareText, ReceiptText, X } from 'lucide-react';
import { approveSubscription, rejectSubscription } from '@/app/actions/subscriptionActions';
import {
  Badge, Button, Card, Empty, Field, LoadError, Modal, PageHeader, PageSkeleton, SearchInput, Segments, Select, Textarea,
} from '@/components/ui';
import { downloadCsv } from '@/lib/csv';
import { useAct, useData } from '@/lib/data';
import { dayKey, formatAgo, formatDate } from '@/lib/dates';
import { money, num } from '@/lib/format';
import { t, translate } from '@/lib/i18n';
import { changeEnd } from '@/lib/subscription';
import type { SubscriptionRequest } from '@/lib/types';
import { cn } from '@/lib/utils';
import { has, Kpis, monthsText } from './shared';

type Status = SubscriptionRequest['status'];
const STATUS = {
  Pending: { tone: 'gold', icon: CircleDashed, color: 'text-gold-700', get label() { return t`To check`; } },
  Approved: { tone: 'brand', icon: CircleCheck, color: 'text-brand-600', get label() { return t`Approved`; } },
  Rejected: { tone: 'danger', icon: CircleX, color: 'text-danger-500', get label() { return t`Rejected`; } },
} as const;
const reasons = () => [t`No payment was found with this TrxID.`, t`The amount does not match.`, t`The sender number does not match.`];

export default function Payments() {
  const { data, error, mutate } = useData('admin', 20_000);
  const { data: settings } = useData('adminSettings');
  const { data: threads } = useData('adminSupport', 20_000);
  const [chosen, setChosen] = useState<Status | 'all' | null>(null);
  const [search, setSearch] = useState('');
  const [months, setMonths] = useState<Record<string, number>>({});
  const [rejecting, setRejecting] = useState<{ request: SubscriptionRequest; reason: string } | null>(null);
  const { act, busy } = useAct();
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const { requests } = data;
  const ends = new Map(data.messes.map((mess) => [mess._id, mess.subscriptionExpiresAt]));
  const of = (status: Status) => requests.filter((request) => request.status === status);
  const total = (rows: SubscriptionRequest[]) => rows.reduce((sum, row) => sum + row.amount, 0);
  const filter = chosen ?? (of('Pending').length ? 'Pending' : 'all');
  const shown = requests.filter(
    (request) => (filter === 'all' || request.status === filter) && has(search, request.messId?.name, request.userId?.name, request.trxId, request.senderPhone),
  );
  // The same TrxID on another request is a warning sign.
  const repeated = (request: SubscriptionRequest) => requests.some((other) => other._id !== request._id && other.status !== 'Rejected' && other.trxId.toLowerCase() === request.trxId.toLowerCase());

  const reject = async (event: FormEvent) => {
    event.preventDefault();
    if (rejecting && (await act('reject', () => rejectSubscription(rejecting.request._id, rejecting.reason), t`Payment rejected`))) setRejecting(null);
  };
  const save = () =>
    downloadCsv(`payments-${dayKey()}`, [
      [t`Date`, t`Mess`, t`User`, t`Amount`, t`Months`, t`Method`, 'TrxID', t`Sender number`, t`Status`],
      ...shown.map((row) => [dayKey(row.createdAt), row.messId?.name ?? '', row.userId?.name ?? '', row.amount, row.months, row.paymentMethod, row.trxId, row.senderPhone, STATUS[row.status].label]),
    ]);

  return (
    <>
      <PageHeader title={t`Payments`} hint={t`Match the TrxID before you approve`}>
        <Button variant="secondary" icon={Download} onClick={save} disabled={!shown.length}>{t`Excel file`}</Button>
      </PageHeader>
      <Kpis
        className="mb-4 sm:grid-cols-3"
        items={(['Pending', 'Approved', 'Rejected'] as const).map((status) => ({ label: STATUS[status].label, value: total(of(status)), format: money, note: t`${num(of(status).length)} payments` }))}
      />
      <Card order={3}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 sm:px-5">
          <SearchInput placeholder={t`Mess, person or TrxID`} value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 basis-60" />
          <Segments
            label={t`Status`} value={filter} onChange={setChosen}
            options={[...(['Pending', 'Approved', 'Rejected'] as const).map((status) => ({ value: status, label: status === 'Pending' && of(status).length ? `${STATUS[status].label} (${num(of(status).length)})` : STATUS[status].label })), { value: 'all', label: t`All` }]}
          />
        </div>
        {shown.length === 0 && <Empty icon={ReceiptText} title={filter === 'Pending' ? t`All payments are checked` : t`Nothing matches`} />}
        <ul className="divide-y divide-line">
          {shown.map((request) => {
            const length = months[request._id] ?? request.months;
            const end = changeEnd(ends.get(request.messId?._id ?? '') ?? null, { type: 'months', months: length });
            const { icon: StatusIcon, color, label, tone } = STATUS[request.status];
            const unread = threads?.find((item) => item._id === request.userId?._id)?.unread ?? 0;
            return (
              <li key={request._id} className="grid gap-3 px-4 py-4 *:min-w-0 sm:px-5 lg:grid-cols-[1fr_1.2fr_auto] lg:items-center">
                <div className="flex items-start gap-3">
                  <StatusIcon className={cn('mt-0.5 size-6 shrink-0', color)} strokeWidth={1.75} aria-hidden />
                  <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{request.messId?.name ?? t`Deleted mess`}</span><Badge tone={tone}>{label}</Badge></p>
                  <p className="truncate text-sm text-muted">{request.userId?.name ?? t`Former user`}, {formatAgo(request.createdAt)}</p>
                  </div>
                </div>
                <div>
                  <p><b className="font-semibold text-ink">{money(request.amount)}</b>, {monthsText(request.months)}, {request.paymentMethod}</p>
                  <p className="text-[15px] break-all">TrxID <b className="font-semibold text-ink select-all">{request.trxId}</b>, {request.senderPhone}</p>
                  {request.status === 'Pending' && repeated(request) && <p className="text-sm font-medium text-danger-700">{t`This TrxID was used in another payment`}</p>}
                  {request.status === 'Pending' && end && <p className="text-sm text-muted">{t`New end after approval: ${formatDate(end)}`}</p>}
                  {request.status === 'Pending' && length !== request.months && <p className="text-sm font-medium text-gold-700">{t`Paid for ${monthsText(request.months)}, but you are giving ${monthsText(length)}`}</p>}
                  {request.grantedMonths && request.grantedMonths !== request.months && <p className="text-sm text-gold-700">{t`${monthsText(request.grantedMonths)} given`}</p>}
                  {request.adminNote && <p className="text-sm text-danger-700">{translate(request.adminNote)}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {request.userId && <Link href={`/admin/support?user=${request.userId._id}`} aria-label={unread ? t`Messages, ${num(unread)} new` : t`Messages`} title={t`Messages`} className="relative flex size-10 items-center justify-center rounded-control text-muted transition hover:bg-sunken hover:text-ink"><MessageSquareText className="size-[18px]" aria-hidden />{unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-5 animate-pop rounded-full bg-danger-500 px-1 text-center text-xs leading-5 font-semibold text-white">{num(unread)}</span>}</Link>}
                  {request.status === 'Pending' && (
                    <>
                      <Button size="sm" variant="dangerGhost" icon={X} onClick={() => setRejecting({ request, reason: reasons()[0] })}>{t`Reject`}</Button>
                      <Select aria-label={t`Months to give`} className="w-32 [&_select]:h-9" value={length} onChange={(event) => setMonths({ ...months, [request._id]: Number(event.target.value) })}>
                        {[...new Set([request.months, ...(settings?.plans ?? []).map((plan) => plan.months)])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{monthsText(value)}</option>)}
                      </Select>
                      <Button size="sm" icon={Check} busy={busy === request._id} disabled={!request.messId} onClick={() => act(request._id, () => approveSubscription(request._id, length), t`Payment approved`)}>{t`Approve`}</Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title={t`Reject this payment?`}>
        {rejecting && (
          <form onSubmit={reject} className="grid gap-4">
            <p>{rejecting.request.messId?.name}, {money(rejecting.request.amount)}, TrxID {rejecting.request.trxId}</p>
            <Field label={t`Reason`} hint={t`The mess will see this.`}><Textarea required maxLength={300} value={rejecting.reason} onChange={(event) => setRejecting({ ...rejecting, reason: event.target.value })} /></Field>
            <div className="-mt-2 flex flex-wrap gap-2">
              {reasons().map((reason) => <Button key={reason} size="sm" variant="secondary" className="h-auto py-1.5 text-left whitespace-normal" onClick={() => setRejecting({ ...rejecting, reason })}>{reason}</Button>)}
            </div>
            <Button type="submit" variant="danger" busy={busy === 'reject'}>{t`Reject payment`}</Button>
          </form>
        )}
      </Modal>
    </>
  );
}
