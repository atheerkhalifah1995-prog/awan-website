// منصة أوان: إنشاء حسابات المدربين والمتدربين وتغيير كلمات المرور (للمدير فقط)
// المفتاح السري SUPABASE_SERVICE_ROLE_KEY يبقى هنا في الخادم ولا يصل إلى المتصفح أبدا.
// النشر: supabase functions deploy admin-users
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'طريقة غير مدعومة' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const auth = req.headers.get('Authorization') ?? '';

    // من يطلب؟ نتحقق أنه مدير نشط
    const asCaller = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: who } = await asCaller.auth.getUser();
    if (!who?.user) return json({ error: 'سجّل الدخول أولا' }, 401);
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: me } = await admin.from('profiles').select('role, active').eq('id', who.user.id).maybeSingle();
    if (!me || me.role !== 'admin' || !me.active) return json({ error: 'هذا الإجراء للمدير فقط' }, 403);

    const b = await req.json().catch(() => ({}));
    const pw = String(b.password ?? '');
    if (pw.length < 8) return json({ error: 'كلمة المرور 8 أحرف على الأقل' }, 400);

    if (b.action === 'create') {
      const email = String(b.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'اكتب بريدا صحيحا' }, 400);
      const role = ['trainer', 'trainee', 'admin'].includes(b.role) ? b.role : 'trainee';
      const meta = {
        full_name: String(b.full_name ?? '').slice(0, 200), phone: String(b.phone ?? '').slice(0, 40),
        org: String(b.org ?? '').slice(0, 200), specialty: String(b.specialty ?? '').slice(0, 200),
        bio: String(b.bio ?? '').slice(0, 2000), role: role === 'admin' ? 'trainee' : role,
      };
      const { data, error } = await admin.auth.admin.createUser({
        email, password: pw, email_confirm: true, user_metadata: meta, app_metadata: { created_by_admin: true },
      });
      if (error) return json({ error: /registered|exists/i.test(error.message) ? 'هذا البريد مسجل مسبقا' : error.message }, 400);
      // ترقية إلى مدير تتم صراحة هنا فقط
      if (role === 'admin') await admin.from('profiles').update({ role: 'admin' }).eq('id', data.user.id);
      const { data: p } = await admin.from('profiles').select('*').eq('id', data.user.id).single();
      return json({ user: p });
    }

    if (b.action === 'password') {
      const id = String(b.id ?? '');
      const { error } = await admin.auth.admin.updateUserById(id, { password: pw });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    return json({ error: 'إجراء غير معروف' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
