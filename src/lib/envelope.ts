export type EnvelopeAddress = {
  lines: string[];
};

export type PaperSize = "number10" | "b5" | "label6x4" | "label85x55";

export type EnvelopeData = {
  sender: EnvelopeAddress;
  recipient: EnvelopeAddress;
  barcode: string;
  humanReadable: string;
  paperSize: PaperSize;
  printFimA: boolean;
  endorsement: string;
};

const PAPER_SIZES: Record<PaperSize, { title: string; width: number; height: number }> = {
  number10: { title: "#10 Envelope", width: 9.5, height: 4.125 },
  b5: { title: "B5", width: 250 / 25.4, height: 176 / 25.4 },
  label6x4: { title: '6 × 4" Label', width: 6, height: 4 },
  label85x55: { title: '8.5 × 5.5" Label', width: 8.5, height: 5.5 },
};

export function openEnvelopePrintPage(data: EnvelopeData): void {
  const fontUrl = new URL(`${import.meta.env.BASE_URL}USPSIMBStandard.ttf`, window.location.origin).toString();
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
  const paper = PAPER_SIZES[data.paperSize];
  const senderLines = data.sender.lines.map((line) => escapeHtml(line));
  const recipientLines = data.recipient.lines.map((line) => escapeHtml(line));
  const recipientWidth = Math.min(4, paper.width - 1);
  const senderWidth = data.printFimA ? Math.max(2, paper.width - 3.25) : Math.min(4, paper.width - 0.5);
  const fim = data.printFimA
    ? `<div class="fim-a" aria-label="FIM A">
        <i style="left:0"></i><i style="left:.0625in"></i><i style="left:.25in"></i>
        <i style="left:.4375in"></i><i style="left:.5in"></i>
      </div>`
    : "";
  const endorsement = data.endorsement.trim()
    ? `<div class="endorsement">${escapeHtml(data.endorsement.trim())}</div>`
    : "";

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(paper.title)}</title>
    <style>
      @page {
        size: ${paper.width}in ${paper.height}in;
        margin: 0;
      }
      * { box-sizing: border-box; }
      body { margin: 0; }
      @font-face {
        font-family: 'USPSIMBStandard';
        src: url('${fontUrl}') format('truetype');
      }
      .sheet {
        width: ${paper.width}in;
        height: ${paper.height}in;
        position: relative;
        overflow: hidden;
        font-family: 'Times New Roman', serif;
      }
      .sender-address {
        width: ${senderWidth}in;
        position: absolute;
        top: .25in;
        left: .25in;
      }
      .recipient-area {
        width: ${recipientWidth}in;
        position: absolute;
        right: .5in;
        bottom: .625in;
      }
      .endorsement {
        margin: .25in;
        font: bold 8pt Arial, sans-serif;
        text-transform: uppercase;
      }
      .usps-barcode {
        font-family: 'USPSIMBStandard';
        font-size: 16pt;
        letter-spacing: .02em;
      }
      .barcode-humanreadable { font-size: 10pt; }
      .recipient-text { margin-top: .1in; }
      .fim-a {
        width: .53125in;
        height: .625in;
        position: absolute;
        top: 0;
        right: 2in;
      }
      .fim-a i {
        width: .03125in;
        height: .625in;
        position: absolute;
        top: 0;
        display: block;
        background: #000;
      }
    </style>
  </head>
  <body>
    <div class="sheet">
      ${fim}
      <div class="sender-address">${senderLines.join("<br />")}</div>
      <div class="recipient-area">
        ${endorsement}
        <div class="delivery-address">
          <div class="usps-barcode">${data.barcode}</div>
          <div class="barcode-humanreadable">${escapeHtml(data.humanReadable)}</div>
          <div class="recipient-text">${recipientLines.join("<br />")}</div>
        </div>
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
