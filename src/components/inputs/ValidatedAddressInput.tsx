import type { AddressInputState } from "../EnvelopeGenerator";

export function ValidatedAddressInput({
  value,
  onChange,
}: {
  value: AddressInputState;
  onChange: (field: keyof AddressInputState, value: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-4">
      <label className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
        ValidatedAddressInput
      </label>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input
          className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm"
          value={value.addressee}
          onChange={(event) => onChange("addressee", event.target.value)}
          placeholder="Addressee"
        />
        <input
          className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm"
          value={value.firm}
          onChange={(event) => onChange("firm", event.target.value)}
          placeholder="Firm"
        />
        <input
          className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm sm:col-span-2"
          value={value.streetAddress}
          onChange={(event) => onChange("streetAddress", event.target.value)}
          placeholder="Street address"
        />
        <input
          className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm sm:col-span-2"
          value={value.secondaryAddress}
          onChange={(event) => onChange("secondaryAddress", event.target.value)}
          placeholder="Secondary address"
        />
        <input
          className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm"
          value={value.city}
          onChange={(event) => onChange("city", event.target.value)}
          placeholder="City"
        />
        <input
          className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm"
          value={value.state}
          onChange={(event) => onChange("state", event.target.value)}
          placeholder="State"
        />
        <input
          className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm sm:col-span-2"
          value={value.zipPlus4AndDp}
          onChange={(event) => onChange("zipPlus4AndDp", event.target.value)}
          placeholder="ZIP+4+2"
        />
      </div>
    </div>
  );
}
