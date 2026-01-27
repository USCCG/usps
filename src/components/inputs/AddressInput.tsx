import type { AddressInputState } from "../EnvelopeGenerator";

export function AddressInput({
  title,
  value,
  onChange,
  helper,
}: {
  title: string;
  value: AddressInputState;
  onChange: (value: AddressInputState) => void;
  helper?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</label>
        {helper ? <span className="text-xs text-slate-400">{helper}</span> : null}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          value={value.addressee}
          onChange={(event) => onChange({ ...value, addressee: event.target.value })}
          placeholder="Addressee"
        />
        <input
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          value={value.firm}
          onChange={(event) => onChange({ ...value, firm: event.target.value })}
          placeholder="Firm"
        />
        <input
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-2"
          value={value.streetAddress}
          onChange={(event) => onChange({ ...value, streetAddress: event.target.value })}
          placeholder="Street address"
        />
        <input
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-2"
          value={value.secondaryAddress}
          onChange={(event) => onChange({ ...value, secondaryAddress: event.target.value })}
          placeholder="Secondary address"
        />
        <input
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          value={value.city}
          onChange={(event) => onChange({ ...value, city: event.target.value })}
          placeholder="City"
        />
        <input
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          value={value.state}
          onChange={(event) => onChange({ ...value, state: event.target.value })}
          placeholder="State"
        />
        <input
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-2"
          value={value.zipPlus4AndDp}
          onChange={(event) => onChange({ ...value, zipPlus4AndDp: event.target.value })}
          placeholder="ZIP+4+2 (e.g. 20500-0003-99)"
        />
      </div>
    </div>
  );
}
