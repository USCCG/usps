import { useI18n } from "../../i18n-context";
import type { SenderAddress } from "../EnvelopeGenerator";

export function SenderAddressInput({
  value,
  onChange,
}: {
  value: SenderAddress;
  onChange: (value: SenderAddress) => void;
}) {
  const { LL } = useI18n();

  return (
    <fieldset>
      <legend>{LL.generator.sender()}</legend>
      <label className="field">
        <textarea rows={4} value={value.lines} onChange={(event) => onChange({ lines: event.target.value })} />
      </label>
    </fieldset>
  );
}
