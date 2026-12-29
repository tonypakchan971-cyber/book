import { NextRequest, NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import { uid } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILES = 10;
const MAX_SIZE = 4 * 1024 * 1024; // 4MB
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const TYPE_NAME: Record<string, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

function ok(data: Record<string, unknown>) { return NextResponse.json({ ok: true, ...data }); }
function err(msg: string, status = 400) { return NextResponse.json({ ok: false, error: msg }, { status }); }

/** 放貨相片上傳：multipart → Vercel Blob（public），token 喺 project env，唔入 code。 */
export async function POST(req: NextRequest) {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return err('相片儲存未設定好，請稍後再試', 500);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return err('上傳唔到，請再試一次');
  }
  const files = form.getAll('files').filter((f): f is File => f instanceof File);
  if (files.length === 0) return err('請揀至少一張相');
  if (files.length > MAX_FILES) return err(`一次最多上傳 ${MAX_FILES} 張相，你揀咗 ${files.length} 張`);
  for (const f of files) {
    if (!ALLOWED.has(f.type)) {
      return err(`「${f.name}」唔係相片格式，只接受 JPEG、PNG、WebP`);
    }
    if (f.size > MAX_SIZE) {
      return err(`「${f.name}」太大（${(f.size / 1024 / 1024).toFixed(1)}MB），每張相最多 4MB`);
    }
    if (f.size === 0) return err(`「${f.name}」係空檔案，上傳唔到`);
  }
  try {
    const urls: string[] = [];
    for (const f of files) {
      const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
      const base = f.name.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9._-]/g, '').slice(-40) || 'photo';
      const blob = await put(`listings/${uid()}-${base}.${ext}`, f, { access: 'public', token });
      urls.push(blob.url);
    }
    return ok({ urls });
  } catch {
    return err('上傳失敗，請檢查網絡再試一次', 500);
  }
}
