const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.SB_URL, process.env.SB_KEY);
(async () => {
  const r = await supabase.rpc('wish_ranking', { p_limit: 3 });
  console.log('rpc error:', r.error && r.error.message, 'data:', JSON.stringify(r.data));
  const q = await supabase.from('wishes').select('id').limit(1);
  console.log('select error:', q.error && q.error.message, 'rows:', q.data && q.data.length);
  process.exit(0);
})();
