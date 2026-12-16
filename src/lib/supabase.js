import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL or Anon Key is missing from environment variables.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Fetches all active stocks in 1000-row pages so Supabase's default 1000-row limit
 * never hides newly added or alphabetically later products.
 */
export async function fetchAllActiveStocks({ orderBy = 'created_at', ascending = false, searchWords = [] } = {}) {
  const pageSize = 1000;
  let from = 0;
  let allData = [];

  while (true) {
    let query = supabase
      .from('stocks')
      .select('*')
      .neq('is_active', false)
      .order(orderBy, { ascending, nullsFirst: false })
      .range(from, from + pageSize - 1);

    if (searchWords.length > 0) {
      searchWords.forEach((word) => {
        query = query.or(
          `part_code.ilike.%${word}%,part_name.ilike.%${word}%,shelf_location.ilike.%${word}%,barcode.ilike.%${word}%,brand.ilike.%${word}%,vehicle_brand.ilike.%${word}%,original_part_number.ilike.%${word}%`
        );
      });
    }

    const { data, error } = await query;
    if (error) throw error;
    if (!data || data.length === 0) break;

    allData = allData.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return allData;
}
