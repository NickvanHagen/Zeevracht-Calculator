import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

export const shippingLines = [
  ['MEDU', 'MSC'], ['COSU', 'Cosco'],
  ['SCJU', 'Shipping Corporation of India'], ['MAEU', 'Maersk'],
  ['ONEU', 'ONE'], ['HDMU', 'HMM'],
  ['YMJA', 'YML'], ['EGLV', 'Evergreen'],
  ['OOLU', 'OOCL'], ['CMDU', 'CMA-CGM'],
  ['HLCU', 'Hapag Lloyd'], ['ZIMU', 'ZIM Lines'],
].map(([value, name]) => ({ value, label: name }));

export type ThcRate = { carrier: string; container_type: string; amount: number; port?: string };

export function normalizePort(port: string) {
  const key = port.trim().toUpperCase();
  return ['ROTTERDAM', 'RTM', 'NLRTM'].includes(key) ? 'NLRTM' : key;
}

export function useThcRates(enabled = true) {
  const [rates, setRates] = useState<ThcRate[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function load() {
      if (!supabase) {
        setError('Supabase is niet ingesteld.');
        return;
      }
      const result = await supabase.from('fcl_thc_rates').select('*');
      if (active) {
        setError(result.error ? [
          'THC: ' + result.error.message,
          result.error.code === 'PGRST205' || result.error.code === '42P01'
            ? 'Controleer of 002_fcl_thc_rates.sql is uitgevoerd in het Supabase-project van deze app.'
            : result.error.code === '25006' ? 'Voer 003_fcl_import_thc.sql uit om de alleen-lezencontrole te herstellen.'
            : result.error.code === '42501' ? 'Controleer de tabelrechten voor authenticated en het TFF-profiel.' : '',
          result.error.code
        ].filter(Boolean).join(' ') : '');
        setRates(result.data ?? []);
      }
    }
    void load();
    window.addEventListener('thc-rates-updated', load);
    return () => { active = false; window.removeEventListener('thc-rates-updated', load); };
  }, [enabled]);
  return { rates, error };
}
