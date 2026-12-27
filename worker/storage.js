const reply = (body, status = 200) => Response.json(body, {status, headers: {'cache-control': 'no-store'}});

export async function storage(request, env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return reply({error: 'Cloud storage is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY.'}, 503);
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.headers.get('origin') !== url.origin) return reply({error: 'Invalid origin'}, 403);
  const key = env.SUPABASE_SECRET_KEY.trim();
  const headers = {apikey: key, 'content-type': 'application/json'};
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  const db = async (path, options = {}) => {
    const result = await fetch(`${env.SUPABASE_URL.trim().replace(/\/$/, '')}/rest/v1/${path}`, {...options, headers: {...headers, ...options.headers}, signal: AbortSignal.timeout(15000)});
    if (!result.ok) {
      let detail = {};
      try { detail = await result.json(); } catch {}
      let reason;
      if (['PGRST205', '42P01'].includes(detail.code)) reason = 'Workbook table is missing or not visible to the API. Run supabase/schema.sql in this Supabase project.';
      else if (detail.code === 'PGRST202') reason = 'Review save function is missing from the API schema cache. Run supabase/schema.sql again.';
      else if (detail.code === '42501') reason = 'Database permission denied. Use the server secret key (not publishable/anon) and run supabase/schema.sql to apply grants.';
      else if (result.status === 401) reason = 'Supabase rejected the credentials. Check that SUPABASE_URL and SUPABASE_SECRET_KEY belong to the same project; use an active sb_secret_ key.';
      else if (result.status === 403) reason = 'Supabase access denied. Use a server secret key and run supabase/schema.sql to apply permissions.';
      else if (result.status === 404) reason = 'Supabase API resource not found. Check the project URL and run supabase/schema.sql.';
      else reason = 'Check Supabase project availability, environment variables and supabase/schema.sql.';
      // Return only our own messages and allowlisted codes, never raw upstream errors.
      const code = ['PGRST205','42P01','PGRST202','42501'].includes(detail.code) ? `, ${detail.code}` : '';
      throw new Error(`Database request failed (HTTP ${result.status}${code}). ${reason}`);
    }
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
