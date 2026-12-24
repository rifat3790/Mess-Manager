import { NextResponse } from 'next/server';
import { beat, current, decline, join, leave, signal, start } from '@/server/calls';
import { endpoint, failure } from '@/server/http';
import { getActor } from '@/server/session';

export const POST = endpoint({ start, join, leave, decline, signal, beat });

export async function GET() {
  try {
    return NextResponse.json(await current(await getActor()), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return failure(error);
  }
}
