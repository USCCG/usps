import type { SenderAddress } from "../EnvelopeGenerator";

export function SenderAddressInput({
  value,
  onChange,
}: {
  value: SenderAddress;
  onChange: (value: SenderAddress) => void;
}) {
  return (
    <div>
      <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">SenderAddress</label>
      <textarea
        className="mt-2 min-h-[120px] w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm"
        value={value.lines}
        onChange={(event) => onChange({ lines: event.target.value })}
      />
    </div>
  );
}
