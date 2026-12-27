const reply = (body, status = 200) => Response.json(body, {status, headers: {'cache-control': 'no-store'}});

export async function authorize(request, env) {
  const configured = env.SUPABASE_URL || env.SUPABASE_SECRET_KEY;
  if (!env.APP_PASSWORD) return configured ? reply({error: 'Set APP_PASSWORD to protect saved workbooks.'}, 503) : null;
  let password = '';
  try { password = atob((request.headers.get('authorization') || '').replace(/^Basic /, '')).split(':').slice(1).join(':'); } catch {}
  const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([digest(password), digest(env.APP_PASSWORD)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (!password || diff) return new Response('Sign in with username reviewer and your workspace password.', {
    status: 401, headers: {'www-authenticate': 'Basic realm="ChutneyAds", charset="UTF-8"', 'cache-control': 'no-store'},
  });
  return null;
}

export async function storage(request, env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return reply({error: 'Cloud storage is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY.'}, 503);
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.headers.get('origin') !== url.origin) return reply({error: 'Invalid origin'}, 403);
  const key = env.SUPABASE_SECRET_KEY;
  const headers = {apikey: key, 'content-type': 'application/json'};
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  const db = async (path, options = {}) => {
    const result = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`, {...options, headers: {...headers, ...options.headers}, signal: AbortSignal.timeout(15000)});
    if (!result.ok) throw new Error('Database request failed. Check Supabase environment variables and run supabase/schema.sql.');
    return result.status === 204 ? null : result.json();
  };
  try {
    const id = url.searchParams.get('id');
    if (id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return reply({error: 'Invalid workbook ID'}, 400);
    if (request.method === 'GET') {
      if (!id) return reply(await db('review_workbooks?select=id,name,updated_at&order=updated_at.desc&limit=100'));
      const rows = await db(`review_workbooks?id=eq.${id}&select=*`);
      return rows.length ? reply(rows[0]) : reply({error: 'Workbook not found'}, 404);
    }
    if (!['POST', 'PATCH'].includes(request.method)) return reply({error: 'Method not allowed'}, 405);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 3000000) return reply({error: 'Workbook is too large for cloud saving (3 MB limit).'}, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return reply({error: 'Invalid JSON'}, 400); }
    if (request.method === 'POST') {
      if (typeof body.name !== 'string' || !body.name || body.name.length > 255 || !Array.isArray(body.headers) || !body.headers.every(h => typeof h === 'string') || !Array.isArray(body.records) || !body.records.length || body.records.length > 20000 || !body.records.every((r, i) => r && r.id === i && Array.isArray(r.values) && typeof r.notes === 'string' && ['Pending', 'Verified', 'Needs follow-up'].includes(r.status))) return reply({error: 'Invalid workbook'}, 400);
      const result = await db('review_workbooks', {method: 'POST', headers: {Prefer: 'return=representation'}, body: JSON.stringify({name: body.name, headers: body.headers, records: body.records})});
      return reply({id: result[0].id}, 201);
    }
    if (!id || !Number.isInteger(body.row) || body.row < 0 || typeof body.notes !== 'string' || body.notes.length > 20000 || !['Pending', 'Verified', 'Needs follow-up'].includes(body.status)) return reply({error: 'Invalid review'}, 400);
    const saved = await db('rpc/save_location_review', {method: 'POST', body: JSON.stringify({workbook_id: id, row_index: body.row, review_status: body.status, field_notes: body.notes})});
    return saved ? reply({saved: true}) : reply({error: 'Workbook or record not found'}, 404);
  } catch (error) { return reply({error: error.message.includes('Database request') ? error.message : 'Cloud save failed. Check your connection and retry.'}, 502); }
}
