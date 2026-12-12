"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { formatearMoneda } from "@/lib/format";
import { cuitValido } from "@/lib/cuit";
import { calcularRenglon, resumir, tipoSugerido, r2, ModoPrecio } from "@/lib/factura";
import { construirPDFFactura, LineaFactura } from "@/lib/pdfFactura";
import { guardarOCompartirPDF } from "@/lib/pdfDocumentos";

export default function FacturaPreview({ documento, items, emisor }: { documento: any; items: any[]; emisor: any }) {
  const router = useRouter();
  const supabase = createClient();
  const cliente = documento.clientes;

  // Los precios mayoristas son finales (IVA incluido): solo se trata como "neto" si el cliente está marcado así a propósito
  const predeterminadoFinal = cliente?.precios_incluyen_iva !== false;
  const [modo, setModo] = useState<ModoPrecio>(predeterminadoFinal ? "final" : "neto");
  const [tipo, setTipo] = useState<"A" | "B">(tipoSugerido(cliente?.condicion_iva));

  const monedaDoc: "ARS" | "USD" = documento.moneda === "USD" ? "USD" : "ARS";
  const tc = Number(documento.tipo_cambio_aplicado) || 1;
  const aMoneda = (ars: number) => (monedaDoc === "USD" ? ars / tc : ars);
  const simbolo = monedaDoc === "USD" ? "U$D " : "$";
  const f = (n: number) => `${simbolo}${formatearMoneda(n)}`;

  const lineas: LineaFactura[] = useMemo(
    () =>
      items.map((i: any) => {
        const prod = i.producto_variantes?.productos;
        const color = i.producto_variantes?.color;
        const alicuota = Number(prod?.alicuota_iva ?? 21);
        const calc = calcularRenglon(aMoneda(Number(i.subtotal)), alicuota, modo);
        return {
          codigo: prod?.codigo ?? "—",
          descripcion: (prod?.nombre ?? "—") + (color ? ` — ${color}` : ""),
          cantidad: Number(i.cantidad),
          alicuota,
          ...calc,
        };
      }),
    [items, modo]
  );

  const resumen = useMemo(() => resumir(lineas), [lineas]);
  const totalVentaErp = r2(aMoneda(Number(documento.total)));
  const diferencia = r2(resumen.total - totalVentaErp);

  // Avisos: todo lo que habría que corregir antes de poder facturar
  const avisos: string[] = [];
  const faltanEmisor = [
    !emisor?.razon_social && "razón social",
    !emisor?.cuit && "CUIT",
    !emisor?.domicilio_fiscal && "domicilio fiscal",
    !emisor?.inicio_actividades && "inicio de actividades",
    !emisor?.ingresos_brutos && "Ingresos Brutos",
  ].filter(Boolean);
  if (faltanEmisor.length > 0) avisos.push(`Faltan datos fiscales de la empresa en Configuración: ${faltanEmisor.join(", ")}.`);

  const condicion = (cliente?.condicion_iva ?? "").trim();
  if (!condicion) avisos.push("El cliente no tiene condición frente al IVA.");
  else if (condicion === "Consumidor Final") {
    if (cliente?.cuit) avisos.push("El cliente figura como Consumidor Final pero tiene CUIT: revisá su condición frente al IVA.");
  } else {
    if (!cliente?.cuit) avisos.push("Falta el CUIT del cliente.");
    else if (!cuitValido(cliente.cuit)) avisos.push("El CUIT del cliente no es válido: revisá los números.");
  }
  if (monedaDoc === "USD") {
    avisos.push(
      "Esta venta es en dólares: la factura en moneda extranjera tiene requisitos propios (cotización y otros) que se resuelven en una etapa posterior. Acá los importes se muestran en U$D."
    );
  }

  const cambioDePredeterminado = (modo === "final") !== predeterminadoFinal;

  async function guardarPredeterminado() {
    if (!cliente?.id) return;
    const { error } = await supabase.from("clientes").update({ precios_incluyen_iva: modo === "final" }).eq("id", cliente.id);
    if (error) alert("Error al guardar: " + error.message);
    else router.refresh();
  }

  async function bajarPDF() {
    const doc = construirPDFFactura({
      tipoFactura: tipo,
      fecha: documento.fecha,
      numeroOperacion: documento.numero,
      moneda: monedaDoc,
      simbolo,
      modoPrecio: modo,
      condicionVenta: documento.forma_pago === "Cuenta Corriente" ? "Cta. Cte." : "Contado",
      emisor: emisor ?? {},
      cliente: {
        nombre: cliente?.nombre ?? "—",
        empresa: cliente?.empresa ?? null,
        cuit: cliente?.cuit ?? null,
        condicion_iva: cliente?.condicion_iva ?? null,
        domicilio: [cliente?.direccion, cliente?.localidad, cliente?.provincia].filter(Boolean).join(", "),
      },
      lineas,
      resumen,
    });
    await guardarOCompartirPDF(doc, `factura-vista-previa-${documento.numero}.pdf`, `Vista previa de factura ${documento.numero}`);
  }

  return (
    <div className="max-w-4xl">
      <Link href={`/documentos/${documento.id}`} className="text-xs text-neutral-400 hover:underline">
        ← Volver a la venta
      </Link>
      <div className="mb-4 mt-1 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Vista previa de factura — Venta #{documento.numero}</h1>
          <p className="text-sm text-neutral-500">
            Solo para revisar los números. No emite nada ni cambia ningún dato de la venta.
          </p>
        </div>
        <button onClick={bajarPDF} className="btn-secondary">
          📄 PDF de la vista previa
        </button>
      </div>

      {avisos.length > 0 && (
        <div className="card mb-4 space-y-1 border border-amber-200 bg-amber-50">
          <p className="text-sm font-medium text-amber-800">Para poder facturar hay que revisar:</p>
          {avisos.map((a, i) => (
            <p key={i} className="text-xs text-amber-800">
              • {a}
            </p>
          ))}
          <p className="pt-1 text-xs text-amber-800">
            <Link href="/clientes/datos-fiscales" className="underline">
              Ver todos los clientes con datos fiscales para revisar
            </Link>
          </p>
        </div>
      )}

      <div className="card mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-neutral-400">Cliente</p>
          <p className="font-medium">{cliente?.nombre ?? "—"}</p>
          <p className="text-xs text-neutral-500">
            {cliente?.condicion_iva || "Sin condición"} · CUIT {cliente?.cuit || "—"}
          </p>
        </div>
        <label>
          <span className="mb-1 block text-xs text-neutral-400">Los precios de este cliente son</span>
          <select className="input" value={modo} onChange={(e) => setModo(e.target.value as ModoPrecio)}>
            <option value="final">Con IVA incluido (precio final)</option>
            <option value="neto">Netos (se les suma el IVA)</option>
          </select>
          {cambioDePredeterminado && (
            <button onClick={guardarPredeterminado} className="mt-1 text-xs text-violet-600 hover:underline">
              Guardar como predeterminado de este cliente
            </button>
          )}
        </label>
        <label>
          <span className="mb-1 block text-xs text-neutral-400">Tipo de comprobante</span>
          <select className="input" value={tipo} onChange={(e) => setTipo(e.target.value as "A" | "B")}>
            <option value="A">Factura A</option>
            <option value="B">Factura B</option>
          </select>
          <span className="mt-1 block text-[11px] text-neutral-400">
            Sugerido: {tipoSugerido(cliente?.condicion_iva)} según su condición. Confirmalo con tu contador.
          </span>
        </label>
      </div>

      <div className="card mb-4 overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-neutral-100 bg-neutral-50 text-left text-neutral-500">
            <tr>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Descripción</th>
              <th className="px-3 py-2 text-right">Cant.</th>
              <th className="px-3 py-2 text-right">IVA %</th>
              <th className="px-3 py-2 text-right">Neto</th>
              <th className="px-3 py-2 text-right">IVA</th>
              <th className="px-3 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {lineas.map((l, i) => (
              <tr key={i} className="border-b border-neutral-50">
                <td className="px-3 py-2 font-mono text-xs text-neutral-500">{l.codigo}</td>
                <td className="px-3 py-2 font-medium">{l.descripcion}</td>
                <td className="px-3 py-2 text-right">{l.cantidad}</td>
                <td className="px-3 py-2 text-right">{l.alicuota}%</td>
                <td className="px-3 py-2 text-right">{f(l.neto)}</td>
                <td className="px-3 py-2 text-right">{f(l.iva)}</td>
                <td className="px-3 py-2 text-right font-medium">{f(l.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card mb-4 ml-auto w-full max-w-sm space-y-1 text-sm">
        <div className="flex justify-between">
          <span className="text-neutral-500">Neto gravado</span>
          <span>{f(resumen.neto)}</span>
        </div>
        {resumen.porAlicuota
          .filter((a) => a.alicuota > 0)
          .map((a) => (
            <div key={a.alicuota} className="flex justify-between">
              <span className="text-neutral-500">IVA {a.alicuota}%</span>
              <span>{f(a.iva)}</span>
            </div>
          ))}
        <div className="flex justify-between border-t border-neutral-100 pt-2 text-lg font-semibold text-violet-700">
          <span>Total factura</span>
          <span>{f(resumen.total)}</span>
        </div>
      </div>

      {diferencia !== 0 && (
        <div className="card border border-sky-200 bg-sky-50 text-xs text-sky-900">
          Con precios netos, el total de la factura ({f(resumen.total)}) es mayor que el total de esta venta en el sistema (
          {f(totalVentaErp)}) en {f(diferencia)}: es el IVA. Cómo se registra esa diferencia en la cuenta corriente y en los reportes se
          define antes de emitir facturas reales; por ahora esta pantalla solo calcula.
        </div>
      )}
    </div>
  );
}