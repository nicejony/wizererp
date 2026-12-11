import jsPDF from "jspdf";
import { formatearMoneda } from "@/lib/format";

const MARGEN = 15;
const DERECHA = 195;

export interface LineaFactura {
  codigo: string;
  descripcion: string;
  cantidad: number;
  alicuota: number;
  neto: number;
  iva: number;
  total: number;
}

// Vista previa de factura A o B. NO es un comprobante válido: no tiene CAE y lleva marca de agua en todas las hojas.
export function construirPDFFactura(p: {
  tipoFactura: "A" | "B";
  fecha: string;
  numeroOperacion: string | number;
  moneda: "ARS" | "USD";
  simbolo: string;
  modoPrecio: "neto" | "final";
  condicionVenta: string;
  emisor: {
    razon_social?: string | null;
    cuit?: string | null;
    condicion_iva?: string | null;
    ingresos_brutos?: string | null;
    inicio_actividades?: string | null;
    domicilio_fiscal?: string | null;
    direccion?: string | null;
  };
  cliente: { nombre: string; empresa?: string | null; cuit?: string | null; condicion_iva?: string | null; domicilio?: string | null };
  lineas: LineaFactura[];
  resumen: { neto: number; total: number; porAlicuota: { alicuota: number; neto: number; iva: number }[] };
}): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const f = (n: number) => `${p.simbolo}${formatearMoneda(n)}`;

  function marcaDeAgua() {
    const ang = (40 * Math.PI) / 180;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(46);
    doc.setTextColor(238, 238, 238);
    const t1 = "VISTA PREVIA";
    const w1 = doc.getTextWidth(t1);
    doc.text(t1, 105 - (w1 / 2) * Math.cos(ang), 150 + (w1 / 2) * Math.sin(ang), { angle: 40 });
    doc.setFontSize(20);
    const t2 = "SIN VALIDEZ FISCAL";
    const w2 = doc.getTextWidth(t2);
    const d = 16;
    doc.text(t2, 105 - (w2 / 2) * Math.cos(ang) + d * Math.sin(ang), 150 + (w2 / 2) * Math.sin(ang) + d * Math.cos(ang), { angle: 40 });
  }

  function nuevaPagina() {
    doc.addPage();
    marcaDeAgua();
    return 20;
  }

  marcaDeAgua();

  // ---- Encabezado: emisor a la izquierda, letra en el centro, datos del comprobante a la derecha ----
  const e = p.emisor;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(30, 30, 30);
  doc.text(doc.splitTextToSize(e.razon_social || "Razón social (completar en Configuración)", 78), MARGEN, 20);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 90, 90);
  let yy = 26;
  const datosEmisor = [
    `CUIT: ${e.cuit || "—"}`,
    `Condición frente al IVA: ${e.condicion_iva || "—"}`,
    `Ingresos Brutos: ${e.ingresos_brutos || "—"}`,
    `Inicio de actividades: ${e.inicio_actividades || "—"}`,
    `Domicilio: ${e.domicilio_fiscal || e.direccion || "—"}`,
  ];
  for (const linea of datosEmisor) {
    const partes = doc.splitTextToSize(linea, 78);
    doc.text(partes, MARGEN, yy);
    yy += 4.5 * partes.length;
  }

  doc.setDrawColor(60, 60, 60);
  doc.rect(97, 14, 16, 16);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.setTextColor(30, 30, 30);
  doc.text(p.tipoFactura, 105, 26, { align: "center" });

  doc.setFontSize(15);
  doc.text("FACTURA", 125, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 90, 90);
  doc.text("N°: lo asigna ARCA al emitir", 125, 26);
  doc.text(`Fecha: ${p.fecha}`, 125, 30.5);
  doc.text(`Operación interna N° ${p.numeroOperacion}`, 125, 35);
  doc.text(`Moneda: ${p.moneda}`, 125, 39.5);

  let y = Math.max(yy, 44) + 2;
  doc.setDrawColor(210, 210, 210);
  doc.line(MARGEN, y, DERECHA, y);
  y += 7;

  // ---- Cliente ----
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text("Cliente", MARGEN, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(30, 30, 30);
  doc.text(p.cliente.nombre + (p.cliente.empresa ? ` (${p.cliente.empresa})` : ""), MARGEN, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text(`CUIT: ${p.cliente.cuit || "—"}   |   Condición frente al IVA: ${p.cliente.condicion_iva || "—"}`, MARGEN, y);
  y += 4.5;
  doc.text(`Domicilio: ${p.cliente.domicilio || "—"}`, MARGEN, y);
  y += 4.5;
  doc.text(`Condición de venta: ${p.condicionVenta}`, MARGEN, y);
  y += 9;

  // ---- Tabla de renglones ----
  const cCodigo = MARGEN;
  const cDesc = MARGEN + 22;
  const cCant = 118;
  const cAlic = 131;
  const cNeto = 156;
  const cIva = 176;
  const cTotal = DERECHA;

  function encabezadoTabla() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(90, 90, 90);
    doc.text("Código", cCodigo, y);
    doc.text("Descripción", cDesc, y);
    doc.text("Cant.", cCant, y, { align: "right" });
    doc.text("IVA %", cAlic, y, { align: "right" });
    doc.text("Neto", cNeto, y, { align: "right" });
    doc.text("IVA", cIva, y, { align: "right" });
    doc.text("Total", cTotal, y, { align: "right" });
    y += 2;
    doc.setDrawColor(210, 210, 210);
    doc.line(MARGEN, y, DERECHA, y);
    y += 5;
  }
  encabezadoTabla();

  for (const l of p.lineas) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const partes = doc.splitTextToSize(l.descripcion, 74);
    const alto = Math.max(6.5, partes.length * 4 + 2.5);
    if (y + alto > 270) {
      y = nuevaPagina();
      encabezadoTabla();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
    }
    doc.setTextColor(120, 120, 120);
    doc.text(l.codigo, cCodigo, y);
    doc.setTextColor(30, 30, 30);
    doc.text(partes, cDesc, y);
    doc.text(String(l.cantidad), cCant, y, { align: "right" });
    doc.text(`${l.alicuota}%`, cAlic, y, { align: "right" });
    doc.text(f(l.neto), cNeto, y, { align: "right" });
    doc.text(f(l.iva), cIva, y, { align: "right" });
    doc.text(f(l.total), cTotal, y, { align: "right" });
    y += alto;
  }

  // ---- Totales ----
  const lineasIva = p.resumen.porAlicuota.filter((a) => a.alicuota > 0);
  if (y + 14 + 5.5 * (lineasIva.length + 2) > 280) y = nuevaPagina();
  doc.setDrawColor(210, 210, 210);
  doc.line(MARGEN + 90, y - 2, DERECHA, y - 2);
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text("Neto gravado", 160, y, { align: "right" });
  doc.setTextColor(30, 30, 30);
  doc.text(f(p.resumen.neto), DERECHA, y, { align: "right" });
  y += 5.5;
  for (const a of lineasIva) {
    doc.setTextColor(90, 90, 90);
    doc.text(`IVA ${a.alicuota}%`, 160, y, { align: "right" });
    doc.setTextColor(30, 30, 30);
    doc.text(f(a.iva), DERECHA, y, { align: "right" });
    y += 5.5;
  }
  y += 1;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(124, 58, 237);
  doc.text("TOTAL", 160, y, { align: "right" });
  doc.text(f(p.resumen.total), DERECHA, y, { align: "right" });
  y += 12;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  const nota =
    p.modoPrecio === "neto"
      ? "Precios netos: el IVA se suma al importe de la operación."
      : "Precios con IVA incluido: el IVA está contenido en el importe de la operación.";
  doc.text(nota, MARGEN, y);
  y += 4.5;
  doc.text("Vista previa generada por el sistema para revisión. No es un comprobante válido: no tiene CAE.", MARGEN, y);

  return doc;
}