import { useI18n } from "../../i18n-context";
import type { AddressInputState } from "../EnvelopeGenerator";

export function AddressInput({
  value,
  pastedAddress,
  deliveryPointCode,
  onChange,
  onPastedAddressChange,
  onDeliveryPointCodeChange,
  onParse,
}: {
  value: AddressInputState;
  pastedAddress: string;
  deliveryPointCode: string;
  onChange: (value: AddressInputState) => void;
  onPastedAddressChange: (value: string) => void;
  onDeliveryPointCodeChange: (value: string) => void;
  onParse: () => void;
}) {
  const { LL } = useI18n();
  const text = LL.generator.recipient;

  return (
    <fieldset>
      <legend>{text.legend()}</legend>
      <p>
        {text.freeIntro()}{" "}
        <a href="https://tools.usps.com/zip-code-lookup.htm" rel="noreferrer" target="_blank">
          {text.lookup()}
        </a>
        . {text.pasteHelp()}
      </p>

      <div className="parser-row">
        <label className="field">
          {text.pasteLabel()}
          <textarea
            onChange={(event) => onPastedAddressChange(event.target.value)}
            placeholder={text.pastePlaceholder()}
            rows={3}
            value={pastedAddress}
          />
        </label>
        <label className="field">
          {text.deliveryPoint()}
          <input
            inputMode="numeric"
            maxLength={2}
            onChange={(event) => onDeliveryPointCodeChange(event.target.value)}
            placeholder="99"
            value={deliveryPointCode}
          />
          <small>{text.deliveryPointHelp()}</small>
        </label>
        <button onClick={onParse} type="button">
          {text.parse()}
        </button>
      </div>

      <div className="form-grid">
        <label className="field">
          {text.addressee()}
          <input value={value.addressee} onChange={(event) => onChange({ ...value, addressee: event.target.value })} />
        </label>
        <label className="field">
          {text.organization()}
          <input value={value.firm} onChange={(event) => onChange({ ...value, firm: event.target.value })} />
        </label>
        <label className="field full">
          {text.address1()}
          <input
            value={value.streetAddress}
            onChange={(event) => onChange({ ...value, streetAddress: event.target.value })}
          />
        </label>
        <label className="field full">
          {text.address2()}
          <input
            value={value.secondaryAddress}
            onChange={(event) => onChange({ ...value, secondaryAddress: event.target.value })}
          />
        </label>
      </div>
      <div className="address-last-row">
        <label className="field">
          {text.city()}
          <input value={value.city} onChange={(event) => onChange({ ...value, city: event.target.value })} />
        </label>
        <label className="field">
          {text.state()}
          <input
            maxLength={2}
            value={value.state}
            onChange={(event) => onChange({ ...value, state: event.target.value })}
          />
        </label>
        <label className="field">
          {text.zip()}
          <input
            value={value.routingZip}
            onChange={(event) => onChange({ ...value, routingZip: event.target.value })}
            placeholder="19901-3618-99"
          />
        </label>
      </div>
    </fieldset>
  );
}
