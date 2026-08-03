import { supabase } from './supabaseClient';

export type RoeStatus = {
  updatedDate: string;
};

const requireSupabase = () => {
  if (!supabase) {
    throw new Error('Supabase is nog niet ingesteld. Voeg VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY toe.');
  }

  return supabase;
};

export const getTodayKey = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

export async function fetchRoeStatus(): Promise<RoeStatus> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_roe_status');

  if (error) {
    throw new Error(error.message);
  }

  const status = Array.isArray(data) ? data[0] : data;

  return {
    updatedDate: String(status?.updated_date ?? ''),
  };
}

export async function markRoeUpdatedToday() {
  const client = requireSupabase();
  const today = getTodayKey();
  const { error } = await client.rpc('mark_roe_updated', {
    p_updated_date: today,
  });

  if (error) {
    throw new Error(error.message);
  }

  return today;
}
