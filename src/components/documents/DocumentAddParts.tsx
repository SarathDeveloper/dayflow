import { useEffect, useState } from 'react';
import { BookUser, Camera, Car, CreditCard, FilePlus2, FileText, Fingerprint, IdCard, ShieldCheck, Upload, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DOCUMENT_TEMPLATES, reminderChoices, reminderLabel, toggleReminder } from '../../lib/documentTemplates';
import type { DocumentTemplate } from '../../lib/documentTemplates';
import { formatFileSize } from '../../lib/documentVault';
import { cn } from '../../lib/cn';
import { Button } from '../ui/Button';

const ICONS: Record<DocumentTemplate['id'], LucideIcon> = {
  aadhaar: Fingerprint, pan: CreditCard, licence: IdCard, passport: BookUser, 'vehicle-rc': Car, insurance: ShieldCheck,
};

const tileClass = 'flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 p-2 text-center text-sm font-semibold text-slate-800 transition-colors hover:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-100 dark:hover:border-indigo-600';
const chipClass = 'min-h-11 rounded-full border px-3.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50';
const chipOn = 'border-indigo-600 bg-indigo-600 text-white';
const chipOff = 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

/** The empty vault: pick what to add. `null` starts a blank document. */
export function DocumentTypeTiles({ disabled, onPick }: { disabled: boolean; onPick: (template: DocumentTemplate | null) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {DOCUMENT_TEMPLATES.map((template) => {
        const Icon = ICONS[template.id];
        return (
          <button key={template.id} type="button" disabled={disabled} className={tileClass} onClick={() => onPick(template)}>
            <Icon className="size-6 text-indigo-600 dark:text-indigo-400" aria-hidden /> {template.title}
          </button>
        );
      })}
      <button type="button" disabled={disabled} className={cn(tileClass, 'col-span-2 min-h-14 flex-row border-dashed sm:col-span-3')} onClick={() => onPick(null)}>
        <FilePlus2 className="size-5 text-indigo-600 dark:text-indigo-400" aria-hidden /> Something else
      </button>
    </div>
  );
}

/** The same quick starts as chips, on the add form. */
export function DocumentTypeChips({ selected, onPick }: { selected: DocumentTemplate | null; onPick: (template: DocumentTemplate) => void }) {
  return (
    <div role="group" aria-label="Document type" className="flex flex-wrap gap-2">
      {DOCUMENT_TEMPLATES.map((template) => (
        <button key={template.id} type="button" aria-pressed={selected?.id === template.id} onClick={() => onPick(template)}
          className={cn(chipClass, selected?.id === template.id ? chipOn : chipOff)}>{template.title}</button>
      ))}
    </div>
  );
}

export function ReminderChips({ selected, onChange }: { selected: number[]; onChange: (days: number[]) => void }) {
  // Days saved earlier stay on offer after being switched off.
  const [choices] = useState(() => reminderChoices(selected));
  return (
    <div role="group" aria-label="Remind me before expiry" className="space-y-1">
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Remind me before it expires</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((days) => (
          <button key={days} type="button" aria-pressed={selected.includes(days)} onClick={() => onChange(toggleReminder(selected, days))}
            className={cn(chipClass, selected.includes(days) ? chipOn : chipOff)}>{reminderLabel(days)}</button>
        ))}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{selected.length ? 'Reminders come at 9:00 in the morning.' : 'No reminders for this document.'}</p>
    </div>
  );
}

function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <div className="flex h-44 items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
      {url
        ? <img src={url} alt={`Preview of ${file.name}`} className="h-full w-full object-contain" />
        : <FileText className="size-10 text-slate-400" aria-hidden />}
    </div>
  );
}

/** One side of a document: take or choose it, then see it. */
export function SidePicker({ label, hint, file, disabled, onCamera, onChoose, onRemove }: {
  label: string;
  hint?: string;
  file: File | null;
  disabled: boolean;
  /** Left out where there is no camera to open. */
  onCamera?: () => void;
  onChoose: () => void;
  onRemove: () => void;
}) {
  return (
    <div role="group" aria-label={label} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}{hint && <span className="font-normal text-slate-500 dark:text-slate-400"> {hint}</span>}</p>
        {file && <Button type="button" size="sm" variant="ghost" className="min-h-11" aria-label={`Remove ${label.toLowerCase()}`} disabled={disabled} onClick={onRemove}><X className="size-4" /> Remove</Button>}
      </div>
      {file && (
        <>
          <FilePreview file={file} />
          <p className="break-all text-xs text-slate-500 dark:text-slate-400">{file.name} · {formatFileSize(file.size)}</p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {onCamera && <Button type="button" className="flex-1" variant={file ? 'secondary' : 'primary'} disabled={disabled} onClick={onCamera}><Camera className="size-4" /> {file ? 'Retake' : 'Take photo'}</Button>}
        <Button type="button" className="flex-1" variant="secondary" disabled={disabled} onClick={onChoose}><Upload className="size-4" /> {file ? 'Change file' : 'Choose file'}</Button>
      </div>
    </div>
  );
}
