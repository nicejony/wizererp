export type ModoPrecio = "neto" | "final";

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Calcula neto, IVA y total de un renglón.
// "neto": el precio no incluye IVA, se le suma.  "final": el precio ya incluye el IVA, se lo separa.
export function calcularRenglon(base: number, alicuota: number, modo: ModoPrecio) {
  if (modo === "neto") {
    const neto = r2(base);
    const iva = r2((neto * alicuota) / 100);
    return { neto, iva, total: r2(neto + iva) };
  }
  const total = r2(base);
  const neto = r2(total / (1 + alicuota / 100));
  return { neto, iva: r2(total - neto), total };
}

export function resumir(lineas: { alicuota: number; neto: number; iva: number; total: number }[]) {
  const porAlicuota: Record<string, { alicuota: number; neto: number; iva: number }> = {};
  let neto = 0;
  let total = 0;
  for (const l of lineas) {
    neto += l.neto;
    total += l.total;
    const clave = String(l.alicuota);
    if (!porAlicuota[clave]) porAlicuota[clave] = { alicuota: l.alicuota, neto: 0, iva: 0 };
    porAlicuota[clave].neto += l.neto;
    porAlicuota[clave].iva += l.iva;
  }
  return {
    neto: r2(neto),
    total: r2(total),
    porAlicuota: Object.values(porAlicuota)
      .sort((a, b) => b.alicuota - a.alicuota)
      .map((a) => ({ alicuota: a.alicuota, neto: r2(a.neto), iva: r2(a.iva) })),
  };
}

// Tipo de comprobante sugerido para un Responsable Inscripto según la condición del cliente (a confirmar con el contador)
export function tipoSugerido(condicionCliente?: string | null): "A" | "B" {
  const c = (condicionCliente ?? "").trim();
  return c === "Responsable Inscripto" || c === "Monotributista" ? "A" : "B";
}