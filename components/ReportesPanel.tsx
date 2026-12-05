"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatearMoneda } from "@/lib/format";
import { traerTodo } from "@/lib/traerTodo";
import TopVendidosWidget from "@/components/TopVendidosWidget";

function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}
function hace6MesesISO() {
  const d = new Date();
  d.setMonth(d.getMonth() - 5);
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

export default function ReportesPanel() {
  const supabase = createClient();

  const [desde, setDesde] = useState(hace6MesesISO());
  const [hasta, setHasta] = useState(hoyISO());
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [ventasTotal, setVentasTotal] = useState(0);
  const [margenTotal, setMargenTotal] = useState(0);
  const [unidadesVendidas, setUnidadesVendidas] = useState(0);
  const [valorStock, setValorStock] = useState(0);
  const [ventasPorMes, setVentasPorMes] = useState<{ mes: string; ventas: number; margen: number }[]>([]);
  const [topProductos, setTopProductos] = useState<{ nombre: string; cantidad: number; monto: number }[]>([]);
  const [stockPorArticulo, setStockPorArticulo] = useState<
    { nombre: string; color: string | null; stock: number; costoUnitarioArs: number; valorTotal: number }[]
  >([]);
  const [sinVentas, setSinVentas] = useState<string[]>([]);

  const [cargandoRentabilidad, setCargandoRentabilidad] = useState(true);
  const [rentabilidadPorArticulo, setRentabilidadPorArticulo] = useState<
    { nombre: string; costoArs: number; precioMayorista: number; rentabilidad: number }[]
  >([]);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setErrorCarga(null);

    try {
      // Todas las ventas del período (se piden de a 1000 hasta traerlas todas)
      const itemsVenta = await traerTodo<any>((d, h) =>
        supabase
          .from("documento_items")
          .select(
            "cantidad, subtotal, costo_unitario, documentos!inner(tipo, fecha), producto_variantes(color, productos(nombre))"
          )
          .eq("documentos.tipo", "venta")
          .gte("documentos.fecha", desde)
          .lte("documentos.fecha", hasta)
          .order("id")
          .range(d, h)
      );

      const { data: tipoCambioData } = await supabase.from("tipo_cambio").select("valor").limit(1).single();
      const tipoCambio = Number(tipoCambioData?.valor) || 1;

      const stockResumen = await traerTodo<any>((d, h) =>
        supabase
          .from("variante_resumen")
          .select("producto_id, color, stock_total")
          .eq("activo", true)
          .gt("stock_total", 0)
          .order("producto_id")
          .order("color")
          .range(d, h)
      );

      const productosData = await traerTodo<any>((d, h) =>
        supabase.from("productos").select("id, nombre, costo, moneda_costo").order("id").range(d, h)
      );
      const productoPorId: Record<string, any> = {};
      for (const p of productosData) productoPorId[p.id] = p;

      const mesesMap: Record<string, { ventas: number; margen: number; orden: string }> = {};
      const productoTotales: Record<string, { cantidad: number; monto: number }> = {};
      const productosVendidosSet = new Set<string>();

      let vTotal = 0;
      let mTotal = 0;
      let unidades = 0;

      for (const item of itemsVenta) {
        // El mes se toma del texto de la fecha (AAAA-MM-DD) para que el día 1 no caiga en el mes anterior por la zona horaria
        const [anio, mesNum] = String(item.documentos.fecha).split("-");
        const orden = `${anio}-${mesNum}`;
        const key = new Date(Number(anio), Number(mesNum) - 1, 1).toLocaleDateString("es-AR", {
          month: "short",
          year: "2-digit",
        });
        const subtotal = Number(item.subtotal);
        const margen = subtotal - Number(item.cantidad) * Number(item.costo_unitario);

        if (!mesesMap[key]) mesesMap[key] = { ventas: 0, margen: 0, orden };
        mesesMap[key].ventas += subtotal;
        mesesMap[key].margen += margen;

        vTotal += subtotal;
        mTotal += margen;
        unidades += Number(item.cantidad);

        const nombre = item.producto_variantes?.productos?.nombre ?? "—";
        if (!productoTotales[nombre]) productoTotales[nombre] = { cantidad: 0, monto: 0 };
        productoTotales[nombre].cantidad += Number(item.cantidad);
        productoTotales[nombre].monto += subtotal;
        productosVendidosSet.add(nombre);
      }

      const ventasPorMesArr = Object.entries(mesesMap)
        .sort((a, b) => a[1].orden.localeCompare(b[1].orden))
        .map(([mes, v]) => ({ mes, ventas: v.ventas, margen: v.margen }));

      const topArr = Object.entries(productoTotales)
        .sort((a, b) => b[1].cantidad - a[1].cantidad)
        .slice(0, 10)
        .map(([nombre, v]) => ({ nombre, cantidad: v.cantidad, monto: v.monto }));

      let valorTotalStock = 0;
      const filasStock = stockResumen
        .map((v: any) => {
          const p = productoPorId[v.producto_id];
          if (!p) return null;
          const costoArs = p.moneda_costo === "USD" ? Number(p.costo) * tipoCambio : Number(p.costo);
          const valorTotal = Number(v.stock_total) * costoArs;
          valorTotalStock += valorTotal;
          return { nombre: p.nombre, color: v.color, stock: Number(v.stock_total), costoUnitarioArs: costoArs, valorTotal };
        })
        .filter(Boolean)
        .sort((a: any, b: any) => b.valorTotal - a.valorTotal) as any[];

      const idsConStock = new Set(stockResumen.map((v: any) => v.producto_id));
      const nombresConStock = new Set(productosData.filter((p) => idsConStock.has(p.id)).map((p) => p.nombre));
      const sinVentasArr = [...nombresConStock].filter((n) => !productosVendidosSet.has(n)).slice(0, 10);

      setVentasTotal(vTotal);
      setMargenTotal(mTotal);
      setUnidadesVendidas(unidades);
      setValorStock(valorTotalStock);
      setVentasPorMes(ventasPorMesArr);
      setTopProductos(topArr);
      setStockPorArticulo(filasStock);
      setSinVentas(sinVentasArr);
    } catch (e: any) {
      setErrorCarga(e?.message ?? "No se pudieron cargar los reportes.");
    }
    setCargando(false);
  }, [desde, hasta]);

  const cargarRentabilidad = useCallback(async () => {
    setCargandoRentabilidad(true);
    try {
      const [productos, { data: tipoCambioData }] = await Promise.all([
        traerTodo<any>((d, h) =>
          supabase
            .from("productos")
            .select("nombre, costo, moneda_costo, moneda_venta, precio_mayorista")
            .eq("activo", true)
            .order("id")
            .range(d, h)
        ),
        supabase.from("tipo_cambio").select("valor").limit(1).single(),
      ]);
      const tipoCambio = Number(tipoCambioData?.valor) || 1;

      // La rentabilidad se calcula sobre el precio MAYORISTA, que es la base de venta
      const filas = productos
        .filter((p) => Number(p.precio_mayorista) > 0)
        .map((p) => {
          const costoArs = p.moneda_costo === "USD" ? Number(p.costo) * tipoCambio : Number(p.costo);
          const precioMayorista =
            p.moneda_venta === "USD" ? Number(p.precio_mayorista) * tipoCambio : Number(p.precio_mayorista);
          const rentabilidad = ((precioMayorista - costoArs) / precioMayorista) * 100;
          return { nombre: p.nombre, costoArs, precioMayorista, rentabilidad };
        })
        .sort((a, b) => b.rentabilidad - a.rentabilidad);

      setRentabilidadPorArticulo(filas);
    } catch {
      setRentabilidadPorArticulo([]);
    }
    setCargandoRentabilidad(false);
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useEffect(() => {
    cargarRentabilidad();
  }, [cargarRentabilidad]);

  return (
    <div className="space-y-6">
      <div className="card">
        <p className="mb-3 text-sm font-medium text-neutral-500">Período</p>
        <div className="flex flex-wrap items-end gap-3">
          <label>
            <span className="mb-1 block text-xs text-neutral-500">Desde</span>
            <input type="date" className="input" value={desde} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label>
            <span className="mb-1 block text-xs text-neutral-500">Hasta</span>
            <input type="date" className="input" value={hasta} onChange={(e) => setHasta(e.target.value)} />
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => {
                const h = hoyISO();
                setDesde(h);
                setHasta(h);
              }}
              className="btn-secondary"
            >
              Hoy
            </button>
            <button
              onClick={() => {
                const d = new Date();
                d.setDate(1);
                setDesde(d.toISOString().slice(0, 10));
                setHasta(hoyISO());
              }}
              className="btn-secondary"
            >
              Este mes
            </button>
            <button
              onClick={() => {
                setDesde(hace6MesesISO());
                setHasta(hoyISO());
              }}
              className="btn-secondary"
            >
              Últimos 6 meses
            </button>
          </div>
        </div>
      </div>

      {errorCarga && (
        <div className="card border border-red-200 bg-red-50 text-sm text-red-700">
          No se pudieron cargar los reportes: {errorCarga}
        </div>
      )}

      {cargando ? (
        <p className="text-sm text-neutral-400">Cargando...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="card">
              <p className="text-sm text-neutral-500">Ventas</p>
              <p className="text-xl font-semibold text-violet-700">${formatearMoneda(ventasTotal)}</p>
            </div>
            <div className="card">
              <p className="text-sm text-neutral-500">Margen</p>
              <p className="text-xl font-semibold text-green-600">${formatearMoneda(margenTotal)}</p>
            </div>
            <div className="card">
              <p className="text-sm text-neutral-500">Unidades vendidas</p>
              <p className="text-xl font-semibold text-neutral-700">{unidadesVendidas}</p>
            </div>
            <div className="card">
              <p className="text-sm text-neutral-500">Valor de stock (a costo)</p>
              <p className="text-xl font-semibold text-neutral-700">${formatearMoneda(valorStock)}</p>
            </div>
          </div>

          <div className="card">
            <p className="mb-4 text-sm font-medium text-neutral-500">Ventas y margen por mes</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[400px] text-sm">
                <thead className="border-b border-neutral-100 text-left text-neutral-500">
                  <tr>
                    <th className="py-2">Mes</th>
                    <th className="py-2 text-right">Ventas</th>
                    <th className="py-2 text-right">Margen</th>
                  </tr>
                </thead>
                <tbody>
                  {ventasPorMes.map((m) => (
                    <tr key={m.mes} className="border-b border-neutral-50">
                      <td className="py-2 font-medium capitalize">{m.mes}</td>
                      <td className="py-2 text-right">${formatearMoneda(m.ventas)}</td>
                      <td className="py-2 text-right text-green-600">${formatearMoneda(m.margen)}</td>
                    </tr>
                  ))}
                  {ventasPorMes.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-neutral-400">
                        No hay ventas en este período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <TopVendidosWidget datos={topProductos} titulo="Top 10 más vendidos en el período" />

          <div className="card">
            <p className="mb-4 text-sm font-medium text-neutral-500">Stock valorizado por artículo</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="border-b border-neutral-100 text-left text-neutral-500">
                  <tr>
                    <th className="py-2">Producto</th>
                    <th className="py-2 text-right">Stock</th>
                    <th className="py-2 text-right">Costo unit.</th>
                    <th className="py-2 text-right">Valor total</th>
                  </tr>
                </thead>
                <tbody>
                  {stockPorArticulo.slice(0, 20).map((f, i) => (
                    <tr key={i} className="border-b border-neutral-50">
                      <td className="py-2 font-medium">
                        {f.nombre} {f.color && <span className="text-neutral-500">— {f.color}</span>}
                      </td>
                      <td className="py-2 text-right">{f.stock}</td>
                      <td className="py-2 text-right">${formatearMoneda(f.costoUnitarioArs)}</td>
                      <td className="py-2 text-right font-medium">${formatearMoneda(f.valorTotal)}</td>
                    </tr>
                  ))}
                  {stockPorArticulo.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-neutral-400">
                        No hay stock cargado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {stockPorArticulo.length > 20 && (
              <p className="mt-2 text-xs text-neutral-400">Mostrando los 20 de mayor valor, de {stockPorArticulo.length} en total.</p>
            )}
          </div>

          {sinVentas.length > 0 && (
            <div className="card">
              <p className="mb-2 text-sm font-medium text-neutral-500">Con stock pero sin ventas en este período</p>
              <p className="mb-3 text-xs text-neutral-400">
                Candidatos a revisar: bajar precio, promocionar, o dejar de reponer.
              </p>
              <div className="flex flex-wrap gap-2">
                {sinVentas.map((n) => (
                  <span key={n} className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                    {n}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="card">
        <p className="mb-1 text-sm font-medium text-neutral-500">Rentabilidad por artículo</p>
        <p className="mb-4 text-xs text-neutral-400">De más rentable a menos rentable (en base al precio mayorista actual).</p>
        {cargandoRentabilidad ? (
          <p className="text-sm text-neutral-400">Cargando...</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 border-b border-neutral-100 bg-white text-left text-neutral-500">
                <tr>
                  <th className="py-2">#</th>
                  <th className="py-2">Producto</th>
                  <th className="py-2 text-right">Costo</th>
                  <th className="py-2 text-right">P. Mayorista</th>
                  <th className="py-2 text-right">Rentabilidad</th>
                </tr>
              </thead>
              <tbody>
                {rentabilidadPorArticulo.map((f, i) => (
                  <tr key={i} className="border-b border-neutral-50">
                    <td className="py-2 text-neutral-400">{i + 1}</td>
                    <td className="py-2 font-medium">{f.nombre}</td>
                    <td className="py-2 text-right">${formatearMoneda(f.costoArs)}</td>
                    <td className="py-2 text-right">${formatearMoneda(f.precioMayorista)}</td>
                    <td className="py-2 text-right">
                      <span className={`font-semibold ${f.rentabilidad < 20 ? "text-red-600" : "text-green-700"}`}>
                        {f.rentabilidad.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))}
                {rentabilidadPorArticulo.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-neutral-400">
                      No hay productos con precio mayorista cargado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
