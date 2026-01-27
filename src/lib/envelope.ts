export type EnvelopeAddress = {
  lines: string[];
};

export type EnvelopeData = {
  sender: EnvelopeAddress;
  recipient: EnvelopeAddress;
  barcode: string;
  humanReadable: string;
};

export function openEnvelopePrintPage(data: EnvelopeData): void {
  const fontUrl = new URL(
    "/USPSIMBStandard.ttf",
    window.location.href,
  ).toString();
  const html = renderEnvelopeHtml(data, fontUrl);
  const win = window.open("", "_blank", "noopener,noreferrer");
  if (!win || !win.document) {
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
}

function renderEnvelopeHtml(data: EnvelopeData, fontUrl: string): string {
  const senderLines = data.sender.lines.map((line) => escapeHtml(line));
  const recipientLines = data.recipient.lines.map((line) => escapeHtml(line));

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>#10 Envelope</title>
    <style>
      @page {
        size: 9.5in 4.125in;
        margin: 0;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
      }
      @font-face {
        font-family: 'USPSIMBStandard';
        src: url('${fontUrl}') format('truetype');
      }
      .envelope {
        width: 9.5in;
        height: 4.125in;
        padding: 0.25in;
        position: relative;
        font-family: 'Times New Roman', serif;
      }
      .sender-address {
        width: 4in;
        height: 1.5in;
        position: absolute;
        top: 0.25in;
        left: 0.25in;
      }
      .recipient-address {
        width: 4in;
        height: 2.5in;
        position: absolute;
        left: 5in;
        bottom: 0.625in;
        display: flex;
        flex-direction: column;
        justify-content: center;
      }
      .usps-barcode {
        font-family: 'USPSIMBStandard';
        font-size: 16pt;
        letter-spacing: 0.02em;
      }
      .barcode-humanreadable {
        font-size: 10pt;
      }
      .recipient-text {
        margin-top: 0.1in;
      }
    </style>
  </head>
  <body>
    <div class="envelope">
      <div class="sender-address">
        ${senderLines.join("<br />")}
      </div>
      <div class="recipient-address">
        <div class="usps-barcode">${data.barcode}</div>
        <div class="barcode-humanreadable">${escapeHtml(data.humanReadable)}</div>
        <div class="recipient-text">${recipientLines.join("<br />")}</div>
      </div>
    </div>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
