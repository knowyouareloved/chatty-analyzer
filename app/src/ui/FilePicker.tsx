import { useState, type ChangeEvent } from 'react';
import { Icon, type IconName } from './Icon';

interface FilePickerProps {
  title: string;
  meta: string;
  /** Shown only where there is a pointer to drag with. */
  drop?: string;
  accept: string;
  icon?: IconName;
  onFile: (file: File) => void;
}

/** A large target for one file: press it to choose, or drop the file on it. */
export function FilePicker({ title, meta, drop, accept, icon = 'file', onFile }: FilePickerProps) {
  const [over, setOver] = useState(false);
  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Reset so choosing the same file again after an error still fires a change.
    event.currentTarget.value = '';
    if (file) onFile(file);
  }
  return (
    <label
      className="picker"
      data-over={over ? 'true' : undefined}
      onDragEnter={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <Icon name={icon} />
      <span className="picker__title">{title}</span>
      <span className="picker__meta">{meta}</span>
      {drop && <span className="picker__meta picker__drop">{drop}</span>}
      <input type="file" accept={accept} onChange={onChange} />
    </label>
  );
}
