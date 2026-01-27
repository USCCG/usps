import { useState } from "react";
import { buildHumanReadableImb, encodeImb } from "../lib/imb";
import { openEnvelopePrintPage } from "../lib/envelope";
import { authenticateAddressApi, validateAddressNewApi } from "../lib/uspsApi";
import { AddressInput } from "./inputs/AddressInput";
import { SenderAddressInput } from "./inputs/SenderAddressInput";
import { ValidatedAddressInput } from "./inputs/ValidatedAddressInput";

export type SenderAddress = {
  lines: string;
};

export type AddressInputState = {
  addressee: string;
  firm: string;
  streetAddress: string;
  secondaryAddress: string;
  city: string;
  state: string;
  zipPlus4AndDp: string;
};

type BarcodeInputState = {
  barcodeId: string;
  serviceTypeId: string;
  mailerId: string;
  serial: string;
};

const EMPTY_ADDRESS: AddressInputState = {
  addressee: "",
  firm: "",
  streetAddress: "",
  secondaryAddress: "",
  city: "",
  state: "",
  zipPlus4AndDp: "",
};

export function EnvelopeGenerator() {
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [apiToken, setApiToken] = useState(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("usps.address.token") ?? "";
  });
  const [sender, setSender] = useState<SenderAddress>({
    lines: "Example Sender\n123 Main St\nSuite 100\nSeattle, WA 98101",
  });
  const [addressInput, setAddressInput] = useState<AddressInputState>({
    ...EMPTY_ADDRESS,
    addressee: "Example Recipient",
    streetAddress: "1600 Pennsylvania Ave NW",
    city: "Washington",
    state: "DC",
    zipPlus4AndDp: "20500-0003-99",
  });
  const [validatedInput, setValidatedInput] = useState<AddressInputState>({
    ...EMPTY_ADDRESS,
  });
  const [barcodeInput, setBarcodeInput] = useState<BarcodeInputState>(() => {
    if (typeof window === "undefined") {
      return {
        barcodeId: "00",
        serviceTypeId: "040",
        mailerId: "",
        serial: "1",
      };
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

  const addressApiBase =
    typeof window === "undefined"
      ? "https://apis.usps.com"
      : `http://${window.location.hostname}:8787/api/usps`;

  const handleFetchToken = async () => {
    setStatus("Fetching token…");
    try {
      const token = await authenticateAddressApi(
        clientId.trim(),
        clientSecret.trim(),
        addressApiBase,
      );
      if ("error" in token) {
        setStatus(`Token error: ${token.error_description ?? token.error}`);
        return;
      }
      setApiToken(token.access_token);
      setStatus("Token fetched.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Token fetch failed.");
    }
  };

  const handleSaveSecret = () => {
    localStorage.setItem("usps.app.consumerkey", clientId.trim());
    localStorage.setItem("usps.app.consumersecret", clientSecret.trim());
    setStatus("Credentials saved to local storage.");
  };

  const handleValidate = async () => {
    setStatus("Validating address…");
    try {
      const { zip5, zip4, dp } = splitZip(addressInput.zipPlus4AndDp);
      const result = await validateAddressNewApi(
        {
          firm: addressInput.firm,
          streetAddress: addressInput.streetAddress,
          secondaryAddress: addressInput.secondaryAddress,
          city: addressInput.city,
          state: addressInput.state,
          zipCode: zip5,
          zipPlus4: zip4,
        },
        apiToken.trim(),
        "Bearer",
        addressApiBase,
      );
      setValidatedInput({
        addressee: addressInput.addressee,
        firm: result.firm,
        streetAddress: result.streetAddress,
        secondaryAddress: result.secondaryAddress,
        city: result.city,
        state: result.state,
        zipPlus4AndDp: formatZip(
          result.zipCode,
          result.zipPlus4,
          result.deliveryPoint || dp,
        ),
      });
      setIsValidated(true);
      setStatus("Address validated.");
    } catch (error) {
      setIsValidated(false);
      setStatus(error instanceof Error ? error.message : "Validation failed.");
    }
  };

  const handleValidatedChange = (
    field: keyof AddressInputState,
    value: string,
  ) => {
    setValidatedInput((prev) => ({ ...prev, [field]: value }));
    setIsValidated(false);
  };

  const handleGenerateEnvelope = () => {
    const { zip5, zip4, dp } = splitZip(validatedInput.zipPlus4AndDp);
    if (zip5.length !== 5) {
      setStatus("ZIP code is required to generate IMb.");
      return;
    }
    if (!barcodeInput.mailerId || !barcodeInput.serial) {
      setStatus("Mailer ID and Serial are required to generate IMb.");
      return;
    }
    const deliveryPointZip = `${zip5}${zip4}${dp}`;
    const barcodeId = Number(barcodeInput.barcodeId);
    const serviceTypeId = Number(barcodeInput.serviceTypeId);
    const barcode = encodeImb({
      barcodeId,
      serviceTypeId,
      mailerId: barcodeInput.mailerId,
      serial: barcodeInput.serial,
      deliveryPointZip,
    });
    const humanReadable = buildHumanReadableImb(
      barcodeId,
      serviceTypeId,
      barcodeInput.mailerId,
      barcodeInput.serial,
      deliveryPointZip,
    );
    const senderLines = sender.lines
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const recipientLines = [
      validatedInput.addressee,
      validatedInput.firm,
      validatedInput.streetAddress,
      validatedInput.secondaryAddress,
      `${validatedInput.city}, ${validatedInput.state} ${validatedInput.zipPlus4AndDp}`.trim(),
    ].filter((line) => line && line.trim().length > 0);

    openEnvelopePrintPage({
      sender: { lines: senderLines },
      recipient: { lines: recipientLines },
      barcode,
      humanReadable,
    });
    localStorage.setItem("usps.imb.serial", barcodeInput.serial.trim());
  };

  const handleSaveMailerId = () => {
    localStorage.setItem("usps.imb.mailerId", barcodeInput.mailerId.trim());
    setStatus("Mailer ID saved to local storage.");
  };

  const handleSerialIncrement = () => {
    const current = Number(barcodeInput.serial);
    if (!Number.isFinite(current)) {
      setStatus("Serial must be numeric to increment.");
      return;
    }
    const next = current + 1;
    const nextValue = String(next);
    setBarcodeInput((prev) => ({ ...prev, serial: nextValue }));
    localStorage.setItem("usps.imb.serial", nextValue);
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-[0_24px_50px_-40px_rgba(15,23,42,0.6)] backdrop-blur">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            EnvelopeGenerator
          </h2>
          <p className="text-sm text-slate-500"></p>
        </div>
        <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
          {isValidated ? "Validated" : "Not validated"}
        </div>
      </div>

      <div className="mt-6 space-y-6">
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            USPS API App Token
          </label>
          <div className="mt-2 grid gap-3">
            <input
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              placeholder="Client ID"
            />
            <input
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={clientSecret}
              onChange={(event) => setClientSecret(event.target.value)}
              placeholder="Client Secret"
              type="password"
            />
            <input
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={apiToken}
              onChange={(event) => setApiToken(event.target.value)}
              placeholder="Fetched access token"
            />
            <button
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              type="button"
              onClick={handleFetchToken}
            >
              Get token
            </button>
            <button
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              type="button"
              onClick={handleSaveSecret}
            >
              Save secret
            </button>
          </div>
        </div>

        <SenderAddressInput value={sender} onChange={setSender} />

        <AddressInput
          title="AddressInput"
          value={addressInput}
          onChange={setAddressInput}
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            type="button"
            onClick={handleValidate}
          >
            Validate address
          </button>
          <button
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            type="button"
            onClick={() => {
              setValidatedInput(addressInput);
              setIsValidated(false);
            }}
          >
            Copy without validation
          </button>
        </div>

        <ValidatedAddressInput
          value={validatedInput}
          onChange={handleValidatedChange}
        />

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            IMb Parameters
          </label>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={barcodeInput.barcodeId}
              onChange={(event) =>
                setBarcodeInput((prev) => ({
                  ...prev,
                  barcodeId: event.target.value,
                }))
              }
              placeholder="Barcode ID (2 digits)"
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={barcodeInput.serviceTypeId}
              onChange={(event) =>
                setBarcodeInput((prev) => ({
                  ...prev,
                  serviceTypeId: event.target.value,
                }))
              }
              placeholder="Service Type ID (3 digits)"
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-2"
              value={barcodeInput.mailerId}
              onChange={(event) => {
                const value = event.target.value;
                setBarcodeInput((prev) => ({ ...prev, mailerId: value }));
              }}
              placeholder="Mailer ID (6 or 9 digits)"
            />
            <button
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:col-span-2"
              type="button"
              onClick={handleSaveMailerId}
            >
              Save Mailer ID
            </button>
            <div className="flex gap-2 sm:col-span-2">
              <input
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                value={barcodeInput.serial}
                onChange={(event) =>
                  setBarcodeInput((prev) => ({
                    ...prev,
                    serial: event.target.value,
                  }))
                }
                placeholder="Serial (9 or 6 digits)"
              />
              <button
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                type="button"
                onClick={handleSerialIncrement}
              >
                +1
              </button>
            </div>
          </div>
        </div>

        <button
          className="w-full rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-500"
          type="button"
          onClick={handleGenerateEnvelope}
        >
          Generate envelope preview
        </button>
        <p className="text-xs text-slate-500">{status}</p>
      </div>
    </section>
  );
}

function splitZip(input: string): { zip5: string; zip4: string; dp: string } {
  const digits = input.replace(/\D/g, "");
  return {
    zip5: digits.slice(0, 5),
    zip4: digits.slice(5, 9),
    dp: digits.slice(9, 11),
  };
}

function formatZip(zip5: string, zip4: string, dp: string): string {
  const parts = [zip5];
  if (zip4) parts.push(zip4);
  if (dp) parts.push(dp);
  return parts.filter(Boolean).join("-");
}
