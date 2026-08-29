import { useState } from "react";
import { useI18n } from "../i18n-context";
import { parseUspsAddress } from "../lib/address";
import { openEnvelopePrintPage, type PaperSize } from "../lib/envelope";
import { buildHumanReadableImb, encodeImb } from "../lib/imb";
import { checkLocalProxy, LOCAL_PROXY_BASE_URL, normalizeProxyUrl } from "../lib/localProxy";
import { USPS_ADDRESS_API_BASE, validateAddressDirect, validateAddressWithLocalProxy } from "../lib/uspsApi";
import { AddressInput } from "./inputs/AddressInput";
import { SenderAddressInput } from "./inputs/SenderAddressInput";
import { ValidatedAddressInput } from "./inputs/ValidatedAddressInput";

export type SenderAddress = { lines: string };

export type AddressInputState = {
  addressee: string;
  firm: string;
  streetAddress: string;
  secondaryAddress: string;
  city: string;
  state: string;
  routingZip: string;
};

type BarcodeInputState = {
  barcodeId: string;
  serviceTypeId: string;
  mailerId: string;
  serial: string;
};

type ProxyStatus = "idle" | "checking" | "online" | "unconfigured" | "offline";
type EndorsementOption =
  | ""
  | "ADDRESS SERVICE REQUESTED"
  | "RETURN SERVICE REQUESTED"
  | "FORWARDING SERVICE REQUESTED"
  | "TEMP-RETURN SERVICE REQUESTED"
  | "custom";

const EMPTY_ADDRESS: AddressInputState = {
  addressee: "",
  firm: "",
  streetAddress: "",
  secondaryAddress: "",
  city: "",
  state: "",
  routingZip: "",
};

export function EnvelopeGenerator() {
  const { LL } = useI18n();
  const text = LL.generator;
  const [addressValidationEnabled, setAddressValidationEnabled] = useState(false);
  const [useAddressProxy, setUseAddressProxy] = useState(false);
  const [proxyStatus, setProxyStatus] = useState<ProxyStatus>("idle");
  const [proxyUrl, setProxyUrl] = useState(LOCAL_PROXY_BASE_URL);
  const [addressApiBaseUrl, setAddressApiBaseUrl] = useState(USPS_ADDRESS_API_BASE);
  const [addressClientId, setAddressClientId] = useState("");
  const [addressClientSecret, setAddressClientSecret] = useState("");
  const [pastedAddress, setPastedAddress] = useState("");
  const [deliveryPointCode, setDeliveryPointCode] = useState("99");
  const [sender, setSender] = useState<SenderAddress>({ lines: "" });
  const [paperSize, setPaperSize] = useState<PaperSize>("number10");
  const [printFimA, setPrintFimA] = useState(false);
  const [endorsementOption, setEndorsementOption] = useState<EndorsementOption>("");
  const [customEndorsement, setCustomEndorsement] = useState("");
  const [addressInput, setAddressInput] = useState<AddressInputState>({ ...EMPTY_ADDRESS });
  const [validatedInput, setValidatedInput] = useState<AddressInputState>({ ...EMPTY_ADDRESS });
  const [barcodeInput, setBarcodeInput] = useState<BarcodeInputState>(() => {
    if (typeof window === "undefined") {
      return { barcodeId: "00", serviceTypeId: "040", mailerId: "", serial: "1" };
    }
    return {
      barcodeId: "00",
      serviceTypeId: "040",
      mailerId: localStorage.getItem("usps.imb.mailerId") ?? "",
      serial: localStorage.getItem("usps.imb.serial") ?? "1",
    };
  });
  const [isValidated, setIsValidated] = useState(false);
  const [status, setStatus] = useState("");

  const checkProxyConnection = async () => {
    setProxyStatus("checking");
    try {
      const health = await checkLocalProxy(proxyUrl);
      setProxyStatus(health.addressValidationConfigured ? "online" : "unconfigured");
    } catch {
      setProxyStatus("offline");
    }
  };

  const handleAddressInputChange = (value: AddressInputState) => {
    setAddressInput(value);
    setIsValidated(false);
  };

  const handleParseAddress = () => {
    const parsed = parseUspsAddress(pastedAddress);
    if (!parsed.ok) {
      const reasons = {
        empty: text.recipient.emptyReason(),
        lineCount: text.recipient.lineCountReason(),
        cityLine: text.recipient.cityLineReason(),
      };
      setStatus(text.recipient.parseError({ reason: reasons[parsed.reason] }));
      return;
    }

    const deliveryPoint = deliveryPointCode.replace(/\D/g, "") || "99";
    if (deliveryPoint.length !== 2) {
      setStatus(text.recipient.parseError({ reason: text.recipient.deliveryPointReason() }));
      return;
    }

    const { zipPlus4, ...parsedAddress } = parsed.address;
    const { zip5, zip4 } = splitZip(zipPlus4);
    setAddressInput((current) => ({
      ...current,
      ...parsedAddress,
      secondaryAddress: "",
      routingZip: formatZip(zip5, zip4, zip4 ? deliveryPoint : ""),
    }));
    setIsValidated(false);
    setStatus(text.recipient.parseSuccess());
  };

  const handleValidationToggle = (enabled: boolean) => {
    setAddressValidationEnabled(enabled);
    setIsValidated(false);
    setProxyStatus("idle");
    setStatus(enabled ? text.enabled() : text.disabled());
  };

  const handleValidate = async () => {
    if (!addressValidationEnabled) return;
    if (useAddressProxy && proxyStatus !== "online") {
      setStatus(text.proxyRequired());
      return;
    }

    setStatus(text.validating());
    try {
      const { zip5, zip4, deliveryPoint } = splitZip(addressInput.routingZip);
      const requestAddress = {
        firm: addressInput.firm,
        streetAddress: addressInput.streetAddress,
        secondaryAddress: addressInput.secondaryAddress,
        city: addressInput.city,
        state: addressInput.state,
        zipCode: zip5,
        zipPlus4: zip4,
      };
      const result = useAddressProxy
        ? await validateAddressWithLocalProxy(requestAddress, normalizeProxyUrl(proxyUrl))
        : await validateAddressDirect(requestAddress, {
            baseUrl: addressApiBaseUrl,
            clientId: addressClientId,
            clientSecret: addressClientSecret,
          });
      setValidatedInput({
        addressee: addressInput.addressee,
        firm: result.firm,
        streetAddress: result.streetAddress,
        secondaryAddress: result.secondaryAddress,
        city: result.city,
        state: result.state,
        routingZip: formatZip(
          result.zipCode,
          result.zipPlus4,
          result.zipPlus4 ? result.deliveryPoint || deliveryPoint || "99" : "",
        ),
      });
      setIsValidated(true);
      setStatus(text.validationSuccess());
    } catch (error) {
      setIsValidated(false);
      const reason = error instanceof Error ? error.message : typeof error === "string" ? error : LL.unknownError();
      setStatus(text.validationFailed({ reason }));
    }
  };

  const handleValidatedChange = (field: keyof AddressInputState, value: string) => {
    setValidatedInput((previous) => ({ ...previous, [field]: value }));
    setIsValidated(false);
  };

  const handleGenerateEnvelope = () => {
    if (addressValidationEnabled && !isValidated) {
      setStatus(text.imb.validateFirst());
      return;
    }

    const recipientAddress = addressValidationEnabled ? validatedInput : addressInput;
    const routingZip = recipientAddress.routingZip.replace(/\D/g, "");
    if (![5, 9, 11].includes(routingZip.length)) {
      setStatus(text.imb.routingInvalid());
      return;
    }
    if (!/^\d[0-4]$/.test(barcodeInput.barcodeId) || !/^\d{3}$/.test(barcodeInput.serviceTypeId)) {
      setStatus(text.imb.trackingFieldsInvalid());
      return;
    }
    const mailerId = barcodeInput.mailerId.trim();
    const serial = barcodeInput.serial.trim();
    const serialLimit = /^\d{6}$/.test(mailerId) ? 9 : /^9\d{8}$/.test(mailerId) ? 6 : 0;
    if (!serialLimit || !/^\d+$/.test(serial) || serial.length > serialLimit) {
      setStatus(text.imb.mailerSerialInvalid());
      return;
    }

    const barcodeId = Number(barcodeInput.barcodeId);
    const serviceTypeId = Number(barcodeInput.serviceTypeId);
    try {
      const barcode = encodeImb({ barcodeId, serviceTypeId, mailerId, serial, deliveryPointZip: routingZip });
      const humanReadable = buildHumanReadableImb(barcodeId, serviceTypeId, mailerId, serial, routingZip);
      const senderLines = sender.lines
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const recipientLines = [
        recipientAddress.addressee,
        recipientAddress.firm,
        recipientAddress.streetAddress,
        recipientAddress.secondaryAddress,
        `${recipientAddress.city}, ${recipientAddress.state} ${formatMailingZip(routingZip)}`.trim(),
      ].filter((line) => line && line.trim().length > 0);

      openEnvelopePrintPage({
        sender: { lines: senderLines },
        recipient: { lines: recipientLines },
        barcode,
        humanReadable,
        paperSize,
        printFimA,
        endorsement: endorsementOption === "custom" ? customEndorsement : endorsementOption,
      });
      localStorage.setItem("usps.imb.serial", serial);
    } catch (error) {
      const reason = error instanceof Error ? error.message : typeof error === "string" ? error : LL.unknownError();
      setStatus(text.imb.generationFailed({ reason }));
    }
  };

  const handleSaveMailerId = () => {
    localStorage.setItem("usps.imb.mailerId", barcodeInput.mailerId.trim());
    setStatus(text.imb.mailerSaved());
  };

  const handleSerialIncrement = () => {
    const current = Number(barcodeInput.serial);
    if (!Number.isFinite(current)) {
      setStatus(text.imb.serialNumeric());
      return;
    }
    const nextValue = String(current + 1);
    setBarcodeInput((previous) => ({ ...previous, serial: nextValue }));
    localStorage.setItem("usps.imb.serial", nextValue);
  };

  return (
    <section>
      <h2>{text.title()}</h2>
      <p>
        <strong>{text.validationStatus()}:</strong>{" "}
        {!addressValidationEnabled ? text.off() : isValidated ? text.validated() : text.needsValidation()}
      </p>

      <fieldset>
        <legend>{text.apiLegend()}</legend>
        <label>
          <input
            checked={addressValidationEnabled}
            id="address-validation-toggle"
            onChange={(event) => handleValidationToggle(event.target.checked)}
            type="checkbox"
          />{" "}
          {text.enableApi()}
        </label>

        {addressValidationEnabled ? (
          <div>
            <p>{text.directUsps()}</p>
            <label>
              <input
                checked={useAddressProxy}
                onChange={(event) => {
                  setUseAddressProxy(event.target.checked);
                  setProxyStatus("idle");
                  setIsValidated(false);
                }}
                type="checkbox"
              />{" "}
              {text.useProxy()}
            </label>
            {useAddressProxy ? (
              <>
                <div className="proxy-row">
                  <label className="field">
                    {text.proxyUrl()}
                    <input
                      value={proxyUrl}
                      onChange={(event) => {
                        setProxyUrl(event.target.value);
                        setProxyStatus("idle");
                        setIsValidated(false);
                      }}
                      placeholder="http://127.0.0.1:8787"
                    />
                  </label>{" "}
                  <ProxyStatusText status={proxyStatus} />
                  <button
                    disabled={proxyStatus === "checking"}
                    onClick={() => void checkProxyConnection()}
                    type="button"
                  >
                    {text.checkAgain()}
                  </button>
                </div>
                {proxyStatus === "offline" ? <p>{text.proxyOffline()}</p> : null}
                {proxyStatus === "unconfigured" ? <p>{text.proxyUnconfigured()}</p> : null}
              </>
            ) : (
              <div className="form-grid">
                <label className="field full">
                  {text.apiBaseUrl()}
                  <input value={addressApiBaseUrl} onChange={(event) => setAddressApiBaseUrl(event.target.value)} />
                </label>
                <label className="field">
                  {text.clientId()}
                  <input value={addressClientId} onChange={(event) => setAddressClientId(event.target.value)} />
                </label>
                <label className="field">
                  {text.clientSecret()}
                  <input
                    autoComplete="off"
                    type="password"
                    value={addressClientSecret}
                    onChange={(event) => setAddressClientSecret(event.target.value)}
                  />
                </label>
              </div>
            )}
          </div>
        ) : null}
      </fieldset>

      <SenderAddressInput value={sender} onChange={setSender} />
      <AddressInput
        value={addressInput}
        pastedAddress={pastedAddress}
        deliveryPointCode={deliveryPointCode}
        onChange={handleAddressInputChange}
        onPastedAddressChange={setPastedAddress}
        onDeliveryPointCodeChange={setDeliveryPointCode}
        onParse={handleParseAddress}
      />

      {addressValidationEnabled ? (
        <p>
          <button disabled={useAddressProxy && proxyStatus !== "online"} type="button" onClick={handleValidate}>
            {text.validate()}
          </button>
        </p>
      ) : null}

      {addressValidationEnabled ? (
        <ValidatedAddressInput value={validatedInput} onChange={handleValidatedChange} />
      ) : null}

      <fieldset>
        <legend>{text.print.legend()}</legend>
        <div className="form-grid">
          <label className="field">
            {text.print.paperSize()}
            <select value={paperSize} onChange={(event) => setPaperSize(event.target.value as PaperSize)}>
              <option value="number10">{text.print.number10()}</option>
              <option value="b5">{text.print.b5()}</option>
              <option value="label6x4">{text.print.label6x4()}</option>
              <option value="label85x55">{text.print.label85x55()}</option>
            </select>
          </label>
          <label>
            <input checked={printFimA} onChange={(event) => setPrintFimA(event.target.checked)} type="checkbox" />{" "}
            {text.print.fimA()}
          </label>
          <label className="field">
            {text.print.endorsement()}
            <select
              value={endorsementOption}
              onChange={(event) => setEndorsementOption(event.target.value as EndorsementOption)}
            >
              <option value="">{text.print.none()}</option>
              <option value="ADDRESS SERVICE REQUESTED">Address Service Requested</option>
              <option value="RETURN SERVICE REQUESTED">Return Service Requested</option>
              <option value="FORWARDING SERVICE REQUESTED">Forwarding Service Requested</option>
              <option value="TEMP—RETURN SERVICE REQUESTED">Temp—Return Service Requested</option>
              <option value="custom">{text.print.custom()}</option>
            </select>
          </label>
          {endorsementOption === "custom" ? (
            <label className="field">
              {text.print.customEndorsement()}
              <input value={customEndorsement} onChange={(event) => setCustomEndorsement(event.target.value)} />
            </label>
          ) : null}
        </div>
        <small>
          {text.print.endorsementNote()} {text.print.scaleNote()}
        </small>
      </fieldset>

      <fieldset>
        <legend>{text.imb.legend()}</legend>
        <div className="imb-grid">
          <label className="field">
            {text.imb.barcodeId()}
            <input
              value={barcodeInput.barcodeId}
              onChange={(event) => setBarcodeInput((previous) => ({ ...previous, barcodeId: event.target.value }))}
              placeholder="00"
            />
          </label>
          <label className="field">
            {text.imb.serviceTypeId()}
            <input
              value={barcodeInput.serviceTypeId}
              onChange={(event) => setBarcodeInput((previous) => ({ ...previous, serviceTypeId: event.target.value }))}
              placeholder="040"
            />
          </label>
          <div className="field">
            <label className="field">
              {text.imb.mailerId()}
              <input
                value={barcodeInput.mailerId}
                onChange={(event) => setBarcodeInput((previous) => ({ ...previous, mailerId: event.target.value }))}
                placeholder="6 / 9"
              />
            </label>
            <button type="button" onClick={handleSaveMailerId}>
              {text.imb.saveMailerId()}
            </button>
          </div>
          <div className="field">
            <label className="field">
              {text.imb.serial()}
              <input
                value={barcodeInput.serial}
                onChange={(event) => setBarcodeInput((previous) => ({ ...previous, serial: event.target.value }))}
                placeholder="9 / 6"
              />
            </label>
            <button type="button" onClick={handleSerialIncrement}>
              +1
            </button>
          </div>
        </div>
      </fieldset>

      <p>
        <button type="button" onClick={handleGenerateEnvelope}>
          {text.imb.generate()}
        </button>
      </p>
      <p role="status">{status}</p>
    </section>
  );
}

function ProxyStatusText({ status }: { status: ProxyStatus }) {
  const { LL } = useI18n();
  const text = LL.generator;
  const labels: Record<ProxyStatus, string> = {
    idle: text.notChecked(),
    checking: text.checking(),
    online: text.ready(),
    unconfigured: text.needsCredentials(),
    offline: text.unavailable(),
  };
  return <span role="status">{labels[status]}</span>;
}

function splitZip(input: string): { zip5: string; zip4: string; deliveryPoint: string } {
  const digits = input.replace(/\D/g, "");
  return {
    zip5: digits.slice(0, 5),
    zip4: digits.slice(5, 9),
    deliveryPoint: digits.slice(9, 11),
  };
}

function formatZip(zip5: string, zip4: string, deliveryPoint: string): string {
  return [zip5, zip4, deliveryPoint].filter(Boolean).join("-");
}

function formatMailingZip(routingZip: string): string {
  return routingZip.length >= 9 ? `${routingZip.slice(0, 5)}-${routingZip.slice(5, 9)}` : routingZip;
}
