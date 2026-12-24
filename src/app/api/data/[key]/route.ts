import { NextResponse } from 'next/server';
import { queries } from '@/server/queries';
import { AppError, getActor } from '@/server/session';

/** All reads go through here, so the browser can load them in parallel. */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  try {
    const { key } = await params;
    if (!Object.hasOwn(queries, key)) throw new AppError('Not found', 404);
    const data = await queries[key as keyof typeof queries](await getActor());
    return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AppError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error(error);
    return NextResponse.json({ error: 'তথ্য আনা যায়নি।' }, { status: 500 });
  }
}
