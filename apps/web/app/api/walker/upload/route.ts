import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
/**
 * Walker photo upload endpoint.
 *
 * Dev mode (NODE_ENV !== 'production'): writes the file to
 * `apps/web/public/uploads/<walkId>/<clientId>.jpg` (gitignored) and returns the
 * resulting public URL. Good enough for local end-to-end testing.
 *
 * Production: mints a signed URL via the Supabase service-role client and returns
 * the final object URL. The client PUTs the blob via the signed URL directly
 * (not through this endpoint) for large files — but for now we accept multipart
 * here to keep the walker UX simple.
 *
 * Either way: the storage path goes into `visit_reports.photo_urls[]` when the
 * walk report is committed.
 */
import { type NextRequest, NextResponse } from 'next/server';

import { getSession } from '@/lib/auth/session';
import { env } from '@/lib/env';
import { createServiceRoleClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface UploadResult {
  url: string;
  clientId: string;
}

export async function POST(
  request: NextRequest,
): Promise<NextResponse<UploadResult | { error: string }>> {
  const session = await getSession();
  // Walker-only. In dev without auth, allow the dev bypass (see TASKS.md).
  if (session.role !== 'walker' && env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const form = await request.formData();
  const walkId = String(form.get('walkId') ?? '');
  const clientId = String(form.get('clientId') ?? '');
  const file = form.get('file');
  if (!walkId || !clientId || !(file instanceof Blob)) {
    return NextResponse.json({ error: 'invalid payload' }, { status: 400 });
  }

  if (env.NODE_ENV === 'production') {
    const supabase = createServiceRoleClient();
    const objectPath = `walks/${walkId}/${clientId}.jpg`;
    const { error } = await supabase.storage.from('walk-photos').upload(objectPath, file, {
      contentType: file.type || 'image/jpeg',
      upsert: false,
    });
    if (error && error.message !== 'The resource already exists') {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    const { data: signed } = await supabase.storage
      .from('walk-photos')
      .createSignedUrl(objectPath, 60 * 60 * 24 * 365);
    return NextResponse.json({ url: signed?.signedUrl ?? '', clientId });
  }

  // --- Dev fallback: write to disk under public/uploads/ ----------------------
  const buf = Buffer.from(await file.arrayBuffer());
  const dir = path.resolve(process.cwd(), 'public', 'uploads', walkId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${clientId}.jpg`), buf);
  return NextResponse.json({
    url: `/uploads/${walkId}/${clientId}.jpg`,
    clientId,
  });
}
