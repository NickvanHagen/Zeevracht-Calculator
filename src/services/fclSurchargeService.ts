import { toSurchargeInputValue } from '../utils/toSurchargeInputValue';
import { supabase } from './supabaseClient';

export type FclSurcharges = {
  dieselPercentage: string;
};

export const defaultFclSurcharges: FclSurcharges = {
  dieselPercentage: '38',
};

const requireSupabase = () => {
  if (!supabase) {
    throw new Error('Supabase is nog niet ingesteld. Voeg VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY toe.');
  }

  return supabase;
};

export async function fetchFclSurcharges(): Promise<FclSurcharges> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_fcl_surcharges');

  if (error) {
    throw new Error(error.message);
  }

  const settings = Array.isArray(data) ? data[0] : data;

  return {
    dieselPercentage: toSurchargeInputValue(settings?.diesel_percentage) ?? defaultFclSurcharges.dieselPercentage,
  };
}

export async function saveFclSurcharges(surcharges: FclSurcharges) {
  const client = requireSupabase();
  const { error } = await client.rpc('update_fcl_surcharges', {
    p_diesel_percentage: Number(surcharges.dieselPercentage.replace(',', '.')) || 0,
  });

  if (error) {
    throw new Error(error.message);
  }
}
