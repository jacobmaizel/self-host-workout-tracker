import { getStore } from '@/lib/db';

export const runtime = 'nodejs';

export function GET() {
  try {
    const store = getStore();
    store.unit();
    store.history(1, 1);
    return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ status: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
