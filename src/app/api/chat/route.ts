import { type NextRequest, NextResponse } from 'next/server';
import { older, presence, read, remove, send, typing } from '@/server/chat';
import { endpoint, failure } from '@/server/http';
import { getActor } from '@/server/session';

export const POST = endpoint({ send, read, typing, remove });

/** Older messages of one conversation, or who is online. */
export async function GET(request: NextRequest) {
  try {
    const actor = await getActor();
    const { searchParams } = request.nextUrl;
    const room = searchParams.get('room');
    return NextResponse.json(room ? await older(actor, room, searchParams.get('before') ?? '') : await presence(actor), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return failure(error);
  }
}
