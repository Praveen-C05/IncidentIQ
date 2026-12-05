import { handleMeRequest } from '@/lib/auth/bff';
import { toNextJsonResponse } from '@/lib/auth/next-response';

export async function GET(request: Request) {
  const result = await handleMeRequest(request);
  return toNextJsonResponse(result);
}
