import { useI18n } from "../../i18n-context";
import type { AddressInputState } from "../EnvelopeGenerator";

export function ValidatedAddressInput({
  value,
  onChange,
}: {
  value: AddressInputState;
  onChange: (field: keyof AddressInputState, value: string) => void;
}) {
  const { LL } = useI18n();
  const text = LL.generator.recipient;

  return (
    <fieldset>
      <legend>{LL.generator.validatedAddress()}</legend>
      <div className="form-grid">
        <label className="field">
          {text.addressee()}
          <input value={value.addressee} onChange={(event) => onChange("addressee", event.target.value)} />
        </label>
        <label className="field">
          {text.organization()}
          <input value={value.firm} onChange={(event) => onChange("firm", event.target.value)} />
        </label>
        <label className="field full">
          {text.address1()}
          <input value={value.streetAddress} onChange={(event) => onChange("streetAddress", event.target.value)} />
        </label>
        <label className="field full">
          {text.address2()}
          <input
            value={value.secondaryAddress}
            onChange={(event) => onChange("secondaryAddress", event.target.value)}
          />
        </label>
      </div>
      <div className="address-last-row">
        <label className="field">
          {text.city()}
          <input value={value.city} onChange={(event) => onChange("city", event.target.value)} />
        </label>
        <label className="field">
          {text.state()}
          <input maxLength={2} value={value.state} onChange={(event) => onChange("state", event.target.value)} />
        </label>
        <label className="field">
          {text.zip()}
          <input value={value.routingZip} onChange={(event) => onChange("routingZip", event.target.value)} />
        </label>
      </div>
    </fieldset>
  );
}
