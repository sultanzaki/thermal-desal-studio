import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { restoreVersion } from '@/lib/versions.ts';

export const POST = route<{ id: string; vid: string }>(async ({ user, params }) => {
  return json(await restoreVersion(db(), user.id, params.id, params.vid));
});
