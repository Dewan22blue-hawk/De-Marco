import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid asset ID' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // RLS enforces organization membership strictly
  const { data: asset, error } = await supabase
    .from('assets')
    .select('id, storage_bucket, storage_path, mime_type, name')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !asset) {
    return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
  }

  const { data: fileBlob, error: downloadError } = await supabase.storage
    .from(asset.storage_bucket)
    .download(asset.storage_path);

  if (downloadError || !fileBlob) {
    return NextResponse.json({ error: 'Failed to read asset file' }, { status: 502 });
  }

  const buffer = await fileBlob.arrayBuffer();
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': asset.mime_type || fileBlob.type || 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
