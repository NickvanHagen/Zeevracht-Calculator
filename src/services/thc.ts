import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

export const shippingLines = [
  ['MEDU', 'MSC (Mediterranean Shipping Company)'], ['COSU', 'Cosco Shipping'],
  ['SCJU', 'Shipping Corporation of India'], ['MAEU', 'Maersk Line'],
  ['ONEU', 'ONE (Ocean Network Express)'], ['HDMU', 'HMM (Hyundai)'],
  ['YMJA', 'YML (Yang Ming)'], ['EGLV', 'Evergreen Line'],
  ['OOLU', 'OOCL (Oriental Overseas Container Line)'], ['CMDU', 'CMA-CGM'],
  ['HLCU', 'Hapag Lloyd'], ['ZIMU', 'ZIM Lines'],
].map(([value, name]) => ({ value, label: value + ' - ' + name }));

export type ThcRate = { carrier: string; container_type: string; amount: number };

export function useThcRates() {
  const [rates, setRates] = useState<ThcRate[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) {
        setError('Supabase is niet ingesteld.');
        return;
      }
      const result = await supabase.from('fcl_thc_rates').select('carrier, container_type, amount');
      if (active) {
        setError(result.error ? 'THC-tarieven konden niet worden geladen.' : '');
        setRates(result.data ?? []);
      }
    }
    void load();
    window.addEventListener('thc-rates-updated', load);
    return () => { active = false; window.removeEventListener('thc-rates-updated', load); };
  }, []);
  return { rates, error };
}
