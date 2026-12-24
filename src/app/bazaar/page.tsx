'use client';

import { type FormEvent, useState } from 'react';
import { CalendarRange, Check, Shuffle, Trash2 } from 'lucide-react';
import { assignBazaar, deleteBazaar, generateBazaar, requestBazaar, setBazaarStatus } from '@/app/actions/bazaarActions';
import {
  Avatar, Badge, Button, Card, CardHeader, Confirm, type Confirmation, Empty, Field, IconButton, Input, LoadError, Notice, PageHeader, PageSkeleton,
  Select, Stepper,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { dayKey, formatDay } from '@/lib/dates';
import { bn, can } from '@/lib/format';
import type { Schedule } from '@/lib/types';
import { cn } from '@/lib/utils';

const STATUS = {
  Pending: { tone: 'gold', label: 'অনুরোধ' },
  Approved: { tone: 'info', label: 'ঠিক হয়েছে' },
  Completed: { tone: 'brand', label: 'সম্পন্ন' },
} as const;

export default function BazaarPage() {
  const me = useMe();
  const manage = can(me, 'canManageBazaar');
  const { data, error, mutate } = useData('bazaar', 30_000);
  const { data: members } = useData(manage ? 'members' : null);
  const { act, busy } = useAct();
  const today = dayKey();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [userId, setUserId] = useState('');
  const [turn, setTurn] = useState(2);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const waiting = data.some((row) => row.status === 'Pending' && row.userId?._id === me._id);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void (manage ? act('save', () => assignBazaar(userId, from, to), 'দায়িত্ব দেওয়া হয়েছে') : act('save', () => requestBazaar(from, to), 'অনুরোধ পাঠানো হয়েছে'));
  };
  const range = (row: Schedule) => (dayKey(row.fromDate) === dayKey(row.toDate) ? formatDay(row.fromDate) : `${formatDay(row.fromDate)} – ${formatDay(row.toDate)}`);

  return (
    <>
      <PageHeader title="বাজারের তারিখ" hint="কবে কার বাজার করার দায়িত্ব" />
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          {!manage && waiting ? (
            <Notice tone="gold" icon={CalendarRange} title="আপনার অনুরোধ অপেক্ষায় আছে">ম্যানেজার মঞ্জুর করলে তালিকায় দেখা যাবে।</Notice>
          ) : (
            <Card order={0} className="p-4 sm:p-5">
              <h2 className="mb-4 text-base">{manage ? 'দায়িত্ব দিন' : 'তারিখ চেয়ে অনুরোধ করুন'}</h2>
              <form onSubmit={submit} className="grid gap-4">
                {manage && (
                  <Field label="সদস্য">
                    <Select required value={userId} onChange={(event) => setUserId(event.target.value)}>
                      <option value="" disabled>সদস্য বাছাই করুন</option>
                      {members?.filter((member) => member.role !== 'Pending').map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
                    </Select>
                  </Field>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="শুরু">
                    <Input type="date" required value={from} onChange={(event) => { setFrom(event.target.value); if (event.target.value > to) setTo(event.target.value); }} />
                  </Field>
                  <Field label="শেষ"><Input type="date" required min={from} value={to} onChange={(event) => setTo(event.target.value)} /></Field>
                </div>
                <Button type="submit" busy={busy === 'save'}>{manage ? 'দায়িত্ব দিন' : 'অনুরোধ পাঠান'}</Button>
              </form>
            </Card>
          )}
          {manage && (
            <Card order={1} className="p-4 sm:p-5">
              <h2 className="text-base">সবার মধ্যে ভাগ করুন</h2>
              <p className="mt-1 text-[15px] text-muted">আজ থেকে মাসের শেষ পর্যন্ত পালা করে দায়িত্ব দেওয়া হবে।</p>
              <div className="my-4 flex items-center justify-between"><span className="font-medium text-ink">একজন কত দিন</span><Stepper label="দিন" value={turn} step={1} max={10} onChange={(value) => setTurn(Math.max(1, value))} /></div>
              <Button
                variant="secondary" icon={Shuffle} className="w-full"
                onClick={() => setConfirm({
                  title: 'নতুন তালিকা বানাবেন?', message: 'আজ থেকে সামনের যেসব তারিখ সম্পন্ন হয়নি, সেগুলো মুছে নতুন তালিকা হবে।', action: 'নতুন তালিকা বানান',
                  run: () => act('generate', () => generateBazaar(turn), 'তালিকা তৈরি হয়েছে'),
                })}
              >
                তালিকা বানান
              </Button>
            </Card>
          )}
        </div>

        <Card order={2}>
          <CardHeader title="এই মাসের তালিকা" hint={data.length > 0 && `${bn(data.length)}টি`} />
          {data.length === 0 && <Empty icon={CalendarRange} title="এখনো কোনো তারিখ ঠিক হয়নি" />}
          <ul className="divide-y divide-line">
            {data.map((row) => {
              const current = dayKey(row.fromDate) <= today && today <= dayKey(row.toDate);
              return (
                <li key={row._id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 pr-2 pl-4 sm:pl-5', current && 'bg-brand-50/60')}>
                  <Avatar name={row.userId?.name} photo={row.userId?.photoURL} />
                  <div className="min-w-0 flex-1 basis-28">
                    <p className="truncate font-medium text-ink">{row.userId?._id === me._id ? 'আপনি' : (row.userId?.name ?? 'সাবেক সদস্য')}</p>
                    <p className="text-[15px]">{range(row)}{current && ', আজ'}</p>
                  </div>
                  <Badge tone={STATUS[row.status].tone} className="mr-2">{STATUS[row.status].label}</Badge>
                  {manage && (
                    <div className="ml-auto flex items-center gap-1">
                      {row.status !== 'Completed' && (
                        <Button
                          size="sm" variant="secondary" icon={Check} busy={busy === row._id}
                          onClick={() => act(row._id, () => setBazaarStatus(row._id, row.status === 'Pending' ? 'Approved' : 'Completed'), row.status === 'Pending' ? 'মঞ্জুর হয়েছে' : 'বাজার সম্পন্ন')}
                        >
                          {row.status === 'Pending' ? 'মঞ্জুর' : 'হয়ে গেছে'}
                        </Button>
                      )}
                      <IconButton
                        icon={Trash2} label="মুছুন" danger
                        onClick={() => setConfirm({
                          title: 'তারিখটি মুছবেন?', message: `${row.userId?.name ?? 'সাবেক সদস্য'}, ${range(row)}`, action: 'মুছে ফেলুন',
                          run: () => act('delete', () => deleteBazaar(row._id), 'তারিখ মুছে গেছে'),
                        })}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
