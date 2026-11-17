/**
 * The invoice as an A4 PDF: who it's from and to, the lines, totals, what's been paid, and how to pay.
 * Amounts carry the currency code (NGN 150,000.00), which every font prints.
 */
import PDFDocument from "pdfkit";
import { registerFonts } from "../profile/cv/kit.js";
import type { Invoice, Settings } from "./freelance.service.js";
import { lineAmount, fromMinor, toMinor } from "./money-math.js";

const NAVY = "#0A274B";
const BLUE = "#1265FC";
const MUTED = "#5B6B82";
const LINE = "#DDE5F0";
const TINT = "#F2F6FC";

export const money = (currency: string, amount: string) => {
  const [w, f] = amount.split(".");
  return `${currency} ${Number(w).toLocaleString("en-GB")}.${f ?? "00"}`;
};
const qty = (q: string) => (q.includes(".") ? q.replace(/0+$/, "").replace(/\.$/, "") : q);
const dateWords = (d: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${d}T00:00:00Z`));

export const invoiceFileName = (inv: Pick<Invoice, "number">) => `Invoice-${inv.number.replace(/[^A-Za-z0-9-]/g, "")}.pdf`;

export function renderInvoice(inv: Invoice, b: Settings, ownerName: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: 48, bottom: 48, left: 52, right: 52 }, bufferPages: true, info: { Title: `Invoice ${inv.number}`, Author: b.businessName || ownerName, Creator: "Velaq" } });
  registerFonts(doc);
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const L = doc.page.margins.left;
  const W = doc.page.width - L - doc.page.margins.right;
  const R = L + W;
  const from = b.businessName || ownerName || "Your business";

  // Header: the business on the left, "Invoice" and its number on the right.
  doc.font("sans-bold").fontSize(20).fillColor(NAVY).text(from, L, 48, { width: W * 0.6 });
  const fromLines = [b.address, b.email, b.phone].filter(Boolean).join("\n");
  if (fromLines) doc.font("sans").fontSize(9.5).fillColor(MUTED).text(fromLines, L, doc.y + 4, { width: W * 0.6, lineGap: 1.5 });
  const headBottom = doc.y;
  doc.font("sans-bold").fontSize(26).fillColor(BLUE).text("INVOICE", L, 46, { width: W, align: "right" });
  doc.font("sans-semibold").fontSize(11).fillColor(NAVY).text(inv.number, L, doc.y, { width: W, align: "right" });
  if (inv.status === "paid") stamp(doc, R - 90, 108, "PAID", "#19AE96");
  if (inv.status === "void") stamp(doc, R - 90, 108, "VOID", "#C4314B");

  // Billed to, and the dates.
  let y = Math.max(headBottom, 130) + 22;
  doc.moveTo(L, y).lineTo(R, y).lineWidth(1).strokeColor(LINE).stroke();
  y += 16;
  doc.font("sans-semibold").fontSize(8.5).fillColor(MUTED).text("BILLED TO", L, y);
  doc.font("sans-bold").fontSize(12).fillColor(NAVY).text(inv.clientName, L, y + 13, { width: W * 0.55 });
  const dates: [string, string][] = [["Invoice date", dateWords(inv.issueDate)], ["Due date", dateWords(inv.dueDate)]];
  dates.forEach(([k, v], i) => {
    doc.font("sans").fontSize(9.5).fillColor(MUTED).text(k, L + W * 0.55, y + i * 18, { width: W * 0.2 });
    doc.font("sans-semibold").fontSize(9.5).fillColor(NAVY).text(v, L + W * 0.75, y + i * 18, { width: W * 0.25, align: "right" });
  });
  y = Math.max(doc.y, y + 40) + 22;

  // Lines.
  const cols = { desc: L + 12, qty: L + W * 0.56, price: L + W * 0.66, amount: L + W * 0.82 };
  const header = (at: number) => {
    doc.rect(L, at, W, 24).fill(NAVY);
    doc.font("sans-semibold").fontSize(9).fillColor("#FFFFFF");
    doc.text("Description", cols.desc, at + 8);
    doc.text("Qty", cols.qty, at + 8, { width: W * 0.08, align: "right" });
    doc.text("Price", cols.price, at + 8, { width: W * 0.15, align: "right" });
    doc.text("Amount", cols.amount, at + 8, { width: R - cols.amount - 12, align: "right" });
    return at + 24;
  };
  y = header(y);
  inv.items.forEach((l, i) => {
    doc.font("sans").fontSize(10);
    const h = Math.max(doc.heightOfString(l.description, { width: W * 0.5 - 12 }), 12) + 14;
    if (y + h > doc.page.height - 200) {
      doc.addPage();
      y = header(doc.page.margins.top);
    }
    if (i % 2 === 1) doc.rect(L, y, W, h).fill(TINT);
    doc.fillColor(NAVY).font("sans").fontSize(10).text(l.description, cols.desc, y + 7, { width: W * 0.5 - 12 });
    doc.text(qty(l.quantity), cols.qty, y + 7, { width: W * 0.08, align: "right" });
    doc.text(money(inv.currency, l.unitPrice).replace(`${inv.currency} `, ""), cols.price, y + 7, { width: W * 0.15, align: "right" });
    doc.font("sans-semibold").text(money(inv.currency, fromMinor(lineAmount(l))).replace(`${inv.currency} `, ""), cols.amount, y + 7, { width: R - cols.amount - 12, align: "right" });
    y += h;
  });
  doc.moveTo(L, y).lineTo(R, y).strokeColor(LINE).stroke();

  // Totals, right-aligned.
  y += 12;
  const totalRow = (label: string, value: string, strong = false, color = NAVY) => {
    doc.font(strong ? "sans-bold" : "sans").fontSize(strong ? 12 : 10).fillColor(strong ? color : MUTED).text(label, L + W * 0.5, y, { width: W * 0.25 });
    doc.font(strong ? "sans-bold" : "sans-semibold").fontSize(strong ? 12 : 10).fillColor(color).text(value, L + W * 0.75, y, { width: W * 0.25 - 12, align: "right" });
    y += strong ? 22 : 17;
  };
  totalRow("Subtotal", money(inv.currency, inv.subtotal));
  if (inv.taxRate) totalRow(`${inv.taxName} (${inv.taxRate}%)`, money(inv.currency, inv.tax));
  doc.moveTo(L + W * 0.5, y).lineTo(R, y).strokeColor(LINE).stroke();
  y += 8;
  totalRow("Total", money(inv.currency, inv.total), true);
  if (toMinor(inv.paid) > 0n) {
    totalRow("Paid", `– ${money(inv.currency, inv.paid)}`);
    totalRow("Balance due", money(inv.currency, inv.balance), true, BLUE);
  }

  // How to pay.
  y += 14;
  const bank = [b.bankName && `Bank: ${b.bankName}`, b.accountName && `Account name: ${b.accountName}`, b.accountNumber && `Account number: ${b.accountNumber}`].filter(Boolean) as string[];
  if ((bank.length || b.payLink) && inv.status !== "paid" && inv.status !== "void") {
    if (y > doc.page.height - 190) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    const boxH = 30 + bank.length * 15 + (b.payLink ? 18 : 0);
    doc.roundedRect(L, y, W, boxH, 8).fill(TINT);
    doc.font("sans-bold").fontSize(10.5).fillColor(NAVY).text("How to pay", L + 14, y + 12);
    let by = y + 30;
    for (const line of bank) {
      doc.font("sans").fontSize(10).fillColor(NAVY).text(line, L + 14, by);
      by += 15;
    }
    if (b.payLink) {
      doc.font("sans-semibold").fontSize(10).fillColor(BLUE).text(`Pay online: ${b.payLink}`, L + 14, by, { link: b.payLink, underline: true, width: W - 28 });
    }
    y += boxH + 14;
  }
  const notes = [inv.notes, b.terms].filter(Boolean).join("\n\n");
  if (notes) {
    doc.font("sans-semibold").fontSize(9).fillColor(MUTED).text("NOTES", L, y);
    doc.font("sans").fontSize(9.5).fillColor(NAVY).text(notes, L, y + 13, { width: W, lineGap: 2 });
  }

  // Footer on every page.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // The footer sits below the bottom margin; lifting the margin while writing it stops PDFKit adding pages.
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const fy = doc.page.height - 34;
    doc.font("sans").fontSize(8).fillColor(MUTED).text(`${inv.number} · Page ${i + 1} of ${range.count}`, L, fy, { width: W / 2, lineBreak: false });
    doc.text("Made with Velaq", L + W / 2, fy, { width: W / 2, align: "right", lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
  doc.flushPages();
  doc.end();
  return done;
}

function stamp(doc: PDFKit.PDFDocument, x: number, y: number, word: string, color: string) {
  doc.save();
  doc.rotate(-12, { origin: [x + 45, y + 14] });
  doc.roundedRect(x, y, 90, 28, 6).lineWidth(2).strokeColor(color).stroke();
  doc.font("sans-bold").fontSize(15).fillColor(color).text(word, x, y + 6, { width: 90, align: "center" });
  doc.restore();
}
