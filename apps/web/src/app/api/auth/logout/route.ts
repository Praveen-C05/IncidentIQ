import { handleLogoutRequest } from '@/lib/auth/bff';
import { toNextJsonResponse } from '@/lib/auth/next-response';

export async function POST(request: Request) {
  const result = await handleLogoutRequest(request);
  return toNextJsonResponse(result);
}
