import { handleHealthRequest } from '@/lib/auth/bff';
import { toNextJsonResponse } from '@/lib/auth/next-response';

export async function GET() {
  const result = await handleHealthRequest();
  return toNextJsonResponse(result);
}
