import { handleLoginRequest } from '@/lib/auth/bff';
import { toNextJsonResponse } from '@/lib/auth/next-response';

export async function POST(request: Request) {
  const result = await handleLoginRequest(request);
  return toNextJsonResponse(result);
}
