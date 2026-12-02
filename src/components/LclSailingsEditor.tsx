import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { emptyLclSailing, type LclSailing, type LclSailingOption } from '../types/lclSailing';
import { SectionCard } from './SectionCard';

type Props = {
  rows: LclSailingOption[];
  setRows: Dispatch<SetStateAction<LclSailingOption[]>>;
};

const columns: { field: keyof LclSailing; label: string; type?: 'date' | 'number' }[] = [
  { field: 'vesselVoyage', label: 'Schip / reis' },
  { field: 'etd', label: 'Vertrek (ETD)', type: 'date' },
  { field: 'eta', label: 'Aankomst (ETA)', type: 'date' },
  { field: 'cargoCutoff', label: 'CFS cut-off' },
  { field: 'documentCutoff', label: 'Documenten cut-off' },
  { field: 'transitDays', label: 'Dagen', type: 'number' },
  { field: 'routing', label: 'Routing' },
];

const option = (sailing: LclSailing): LclSailingOption => ({
  ...sailing,
  id: crypto.randomUUID(),
  included: false,
});

export function LclSailingsEditor({ rows, setRows }: Props) {
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [source, setSource] = useState<File>();
  const [previewUrl, setPreviewUrl] = useState('');
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!source) return;
    const url = URL.createObjectURL(source);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);

  const importFile = async (file: File) => {
    setReading(true);
    setError('');
    setMessage('');
    try {
      const { readLclSailings } = await import('../services/readLclSailings');
      const sailings = await readLclSailings(file);
      if (!active.current) return;
      setSource(file);
      if (sailings.length === 0) {
        setError('Geen afvaarten herkend. Probeer een scherp screenshot met kolomkoppen of voeg de afvaarten handmatig toe.');
        return;
      }
      const imported = sailings.map(option);
      setRows(current => [...current, ...imported]);
      setMessage(`${imported.length} ${imported.length === 1 ? 'afvaart herkend' : 'afvaarten herkend'}. Vergelijk de gegevens met het screenshot voordat je ze aanvinkt.`);
    } catch (reason) {
      if (!active.current) return;
      setError(reason instanceof Error && reason.message.startsWith('Kies een')
        ? reason.message
        : 'Het screenshot kon niet worden uitgelezen. Probeer het opnieuw of voeg de afvaarten handmatig toe.');
    } finally {
      if (active.current) setReading(false);
    }
  };

  const updateRow = (id: string, changes: Partial<LclSailingOption>) =>
    setRows(current => current.map(row => row.id === id ? { ...row, ...changes } : row));

  return (
    <SectionCard title="Afvaarten aanbieden" description="Vink de gecontroleerde afvaarten aan die de klant op de offerte mag zien.">
      <div className="table-actions sailing-actions">
        <label className="field">
          <span>Screenshot van de agent</span>
          <input
            accept="image/png,image/jpeg,image/webp"
            disabled={reading}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void importFile(file);
            }}
            type="file"
          />
        </label>
        <button onClick={() => setRows(current => [...current, option(emptyLclSailing)])} type="button">Afvaart toevoegen</button>
      </div>
      {reading || message ? <p className="settings-status" role="status">{reading ? 'Screenshot wordt uitgelezen…' : message}</p> : null}
      {error ? <p className="settings-error" role="alert">{error}</p> : null}
      {previewUrl ? (
        <details className="sailing-source">
          <summary>Laatste bronafbeelding bekijken</summary>
          <img alt="Afvaarttabel van de agent" src={previewUrl} />
        </details>
      ) : null}
      {rows.length ? (
        <div className="shipment-table-wrap">
          <table className="sailing-editor-table">
            <thead>
              <tr>
                <th scope="col">Op PDF</th>
                {columns.map(({ field, label }) => <th key={field} scope="col">{label}</th>)}
                <th scope="col">Acties</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id}>
                  <td>
                    <input aria-label={`Afvaart ${index + 1} op PDF`} checked={row.included} onChange={(event) => updateRow(row.id, { included: event.target.checked })} type="checkbox" />
                  </td>
                  {columns.map(({ field, label, type }) => (
                    <td key={field}>
                      <input
                        aria-label={`${label} afvaart ${index + 1}`}
                        min={type === 'number' ? 0 : undefined}
                        onChange={(event) => updateRow(row.id, { [field]: event.target.value })}
                        placeholder={field === 'cargoCutoff' || field === 'documentCutoff' ? 'jjjj-mm-dd uu:mm' : undefined}
                        title={row[field] || undefined}
                        type={type ?? 'text'}
                        value={row[field]}
                      />
                    </td>
                  ))}
                  <td><button className="delete-button" aria-label={`Afvaart ${index + 1} verwijderen`} onClick={() => setRows(current => current.filter(item => item.id !== row.id))} type="button">×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </SectionCard>
  );
}
