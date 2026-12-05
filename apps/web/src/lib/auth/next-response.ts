import { NextResponse } from 'next/server';
import type { BffResult } from './bff';

export function toNextJsonResponse<TBody>(
  result: BffResult<TBody>,
): NextResponse<TBody> {
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: {
      'Cache-Control': 'no-store',
      ...(result.headers ?? {}),
    },
  });

  if (result.cookie) {
    response.cookies.set(result.cookie);
  }

  return response;
}
