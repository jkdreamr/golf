import { useRef, useState, type ReactNode } from "react";

export async function downloadImage(svg: SVGSVGElement, filename: string) {
  const markup = new XMLSerializer().serializeToString(svg);
  const source = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = reject;
      image.src = source;
    });
    const canvas = document.createElement("canvas");
    canvas.width = svg.viewBox.baseVal.width * 2;
    canvas.height = svg.viewBox.baseVal.height * 2;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Image unavailable")), "image/png"));
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function ShareImage({ title, filename, fields, children, height = 540 }: {
  title: string;
  filename: string;
  fields: { id: string; label: string }[];
  children: (included: ReadonlySet<string>) => ReactNode;
  height?: number;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [included, setIncluded] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function save() {
    if (!svg.current) return;
    setBusy(true);
    setError(false);
    try { await downloadImage(svg.current, filename); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <details className="viz-share">
    <summary>{title}</summary>
    <div className="viz-share__layout">
      <svg className="viz-share__preview" ref={svg} viewBox={`0 0 540 ${height}`} width="540" height={height}
        role="img" aria-label={`${title} preview`} fontFamily="system-ui, sans-serif">
        <rect width="540" height={height} fill="#f4f1e8" />
        <path d="M32 69H508" stroke="#6c776c" />
        <text x="32" y="51" fill="#19372d" fontSize="20" fontWeight="650">Pin</text>
        <text x="508" y="51" fill="#19372d" fontSize="20" textAnchor="end">{title}</text>
        {children(included)}
      </svg>
      <div className="viz-share__controls">
        <fieldset disabled={busy}><legend>Include in Image</legend>
          {fields.map(({ id, label }) => <label key={id}>
            <input type="checkbox" checked={included.has(id)} onChange={(event) => {
              const checked = event.currentTarget.checked;
              setIncluded((previous) => {
                const next = new Set(previous);
                if (checked) next.add(id);
                else next.delete(id);
                return next;
              });
            }} />{label}
          </label>)}
        </fieldset>
        <button type="button" className="button button--primary" disabled={busy} onClick={() => void save()}>Download {title}</button>
        {error && <p role="alert">Couldn’t save the image. Try again.</p>}
      </div>
    </div>
  </details>;
}
