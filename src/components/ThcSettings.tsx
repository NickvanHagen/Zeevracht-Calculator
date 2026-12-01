import { useState } from 'react';
import { normalizePort, shippingLines, useThcRates } from '../services/thc';
import { supabase } from '../services/supabaseClient';
import { containerTypeOptions } from '../config/options';
import { SelectField } from './SelectField';

export function ThcSettings() {
  const { rates, error } = useThcRates();
  const [carrier, setCarrier] = useState('MEDU');
  const [type, setType] = useState('20ft');
  const [draft, setDraft] = useState<string>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [port, setPort] = useState('');
  const rate = rates.find(row => row.carrier === carrier && row.container_type === type && (row.port ?? '') === normalizePort(port));
  return <details className="settings-section">
    <summary>THC per rederij</summary>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!supabase || draft === undefined || !draft.trim()) return;
      setBusy(true);
      try {
        const { error: saveError } = await supabase.from('fcl_thc_rates')
          .upsert({ carrier, container_type: type, port: normalizePort(port), amount: Number(draft) });
        if (saveError) throw saveError;
        window.dispatchEvent(new Event('thc-rates-updated'));
        setMessage('Tarief opgeslagen.');
      } catch (reason) {
        const detail = reason && typeof reason === 'object' && 'message' in reason ? String(reason.message) : 'Controleer de verbinding.';
        setMessage('THC opslaan mislukt. ' + detail);
      }
      finally { setBusy(false); }
    }}>
      <SelectField label="Rederij" name="thcSettingsCarrier" options={shippingLines} value={carrier} disabled={busy}
        onChange={e => { setCarrier(e.target.value); setDraft(undefined); setMessage(''); }} />
      <SelectField label="Containertype" name="thcSettingsType" options={containerTypeOptions} value={type} disabled={busy}
        onChange={e => { setType(e.target.value); setDraft(undefined); setMessage(''); }} />
      <label className="field"><span>Loshaven (leeg = algemeen tarief)</span>
        <input value={port} disabled={busy} onChange={e=>{setPort(e.target.value); setDraft(undefined); setMessage('');}} />
      </label>
      <label className="field"><span>THC per container (EUR)</span>
        <input type="number" min="0" max="9999999999.99" step="0.01" required disabled={busy}
          placeholder="Nog niet ingesteld" value={draft ?? rate?.amount ?? ''}
          onChange={e => { setDraft(e.target.value); setMessage(''); }} />
      </label>
      <button className="settings-secondary-button" disabled={busy || !supabase || !draft} type="submit">Tarief opslaan</button>
      {(message || error) && <p role="status">{message || error}</p>}
    </form>
  </details>;
}
