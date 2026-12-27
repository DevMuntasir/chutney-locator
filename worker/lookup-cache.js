// Enable only when your Google agreement permits caching the returned fields.
export function lookupCache(env, query) {
  if (env.GOOGLE_PLACES_CACHE_ENABLED !== 'true') return null;
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) throw Error('Lookup cache requires Supabase configuration.');
  const key = env.SUPABASE_SECRET_KEY.trim();
  const headers = {apikey: key, 'content-type': 'application/json'};
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  const cacheKey = JSON.stringify(['mosque-v1', query.lat, query.lng, query.minDistance, query.maxDistance]);
  const endpoint = env.SUPABASE_URL.trim().replace(/\/$/, '') + '/rest/v1/nearby_lookup_cache';
  const request = async (suffix, options = {}) => {
    const response = await fetch(endpoint + suffix, {...options, headers: {...headers, ...options.headers}, signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Lookup cache unavailable. Check Supabase settings and run supabase/schema.sql.');
    return response.status === 204 ? null : response.json();
  };
  return {
    async read() {
      const rows = await request('?cache_key=eq.' + encodeURIComponent(cacheKey) + '&select=places,fetched_at&limit=1');
      return rows[0] || null;
    },
    async write(places) {
      const fetched_at = new Date().toISOString();
      await request('?on_conflict=cache_key', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=minimal'}, body: JSON.stringify({cache_key: cacheKey, places, fetched_at})});
      return fetched_at;
    }
  };
}
