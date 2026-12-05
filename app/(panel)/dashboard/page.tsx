import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { formatearMoneda } from "@/lib/format";
import { traerTodo } from "@/lib/traerTodo";
import EmbarquesWidget from "@/components/EmbarquesWidget";
import TopVendidosWidget from "@/components/TopVendidosWidget";
import { LayoutDashboard } from "lucide-react";

function fechaISO(diasAtras: number) {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  return d.toISOString().slice(0, 10);
}

export default async function DashboardPage() {
  const supabase = createClient();
  const hoy = new Date().toISOString().slice(0, 10);
  const inicioMes = new Date();
  inicioMes.setDate(1);
  const inicioMesISO = inicioMes.toISOString().slice(0, 10);
  const hace30 = fechaISO(30);
  const hace90 = fechaISO(90);

  const [
    { data: ventasHoy },
    { data: devolucionesHoy },
    { data: ventasMes },
    { data: devolucionesMes },
    { data: pendientes },
    { data: embarques },
    stockResumen,
    itemsVenta90,
    itemsVenta30,
    movimientosCuenta,
    clientes,
  ] = await Promise.all([
    supabase.from("documentos").select("total").eq("tipo", "venta").eq("fecha", hoy),
    supabase.from("documentos").select("total").eq("tipo", "nota_credito").eq("fecha", hoy),
    supabase.from("documentos").select("total").eq("tipo", "venta").gte("fecha", inicioMesISO),
    supabase.from("documentos").select("total").eq("tipo", "nota_credito").gte("fecha", inicioMesISO),
    supabase.from("documentos").select("id").eq("tipo", "presupuesto").eq("estado", "confirmado"),
    supabase.from("embarques").select("*").eq("activo", true).order("fecha"),
    traerTodo((d, h) =>
      supabase
        .from("variante_resumen")
        .select("producto_id, stock_total, stock_minimo")
        .eq("activo", true)
        .order("producto_id")
        .order("color")
        .range(d, h)
    ),
    // Ventas de los últimos 90 días, para el Top 10
    traerTodo((d, h) =>
      supabase
        .from("documento_items")
        .select("cantidad, subtotal, documentos!inner(tipo, fecha), producto_variantes(productos(nombre))")
        .eq("documentos.tipo", "venta")
        .gte("documentos.fecha", hace90)
        .order("id")
        .range(d, h)
    ),
    // Ventas de los últimos 30 días, para saber qué productos rotan
    traerTodo((d, h) =>
      supabase
        .from("documento_items")
        .select("documentos!inner(tipo, fecha), producto_variantes(producto_id)")
        .eq("documentos.tipo", "venta")
        .gte("documentos.fecha", hace30)
        .order("id")
        .range(d, h)
    ),
    traerTodo((d, h) =>
      supabase.from("movimientos_cuenta").select("*").eq("entidad_tipo", "cliente").order("id").range(d, h)
    ),
    traerTodo((d, h) => supabase.from("clientes").select("id").order("id").range(d, h)),
  ]);

  // Ventas netas de devoluciones
  const totalHoy =
    (ventasHoy ?? []).reduce((s, d) => s + Number(d.total), 0) -
    (devolucionesHoy ?? []).reduce((s, d) => s + Number(d.total), 0);
  const totalMes =
    (ventasMes ?? []).reduce((s, d) => s + Number(d.total), 0) -
    (devolucionesMes ?? []).reduce((s, d) => s + Number(d.total), 0);

  // Stock: sin stock (cero o negativo) vs. bajo mínimo
  const sinStock = stockResumen.filter((v: any) => Number(v.stock_total) <= 0);
  const bajoMinimo = stockResumen.filter((v: any) => Number(v.stock_total) > 0 && Number(v.stock_total) <= Number(v.stock_minimo));

  // Clientes con deuda vencida (>30 días), evaluando cada moneda por separado
  const saldos: Record<string, number> = {};
  const cargoMasViejo: Record<string, string> = {};
  for (const m of movimientosCuenta as any[]) {
    const clave = `${m.entidad_id}|${m.moneda === "USD" ? "USD" : "ARS"}`;
    const signo = m.tipo === "cargo" ? 1 : -1;
    saldos[clave] = (saldos[clave] ?? 0) + signo * Number(m.monto);
    if (m.tipo === "cargo" && (!cargoMasViejo[clave] || m.fecha < cargoMasViejo[clave])) {
      cargoMasViejo[clave] = m.fecha;
    }
  }
  const hoyDate = new Date();
  const clientesDeudaVencida = (clientes as any[]).filter((c) =>
    ["ARS", "USD"].some((moneda) => {
      const clave = `${c.id}|${moneda}`;
      const fechaCargo = cargoMasViejo[clave];
      const dias = fechaCargo ? Math.floor((hoyDate.getTime() - new Date(fechaCargo).getTime()) / 86400000) : 0;
      return (saldos[clave] ?? 0) > 0.005 && dias > 30;
    })
  );

  // Productos sin rotación: con stock y sin ninguna venta en los últimos 30 días
  const idsConStock = [...new Set(stockResumen.filter((v: any) => Number(v.stock_total) > 0).map((v: any) => v.producto_id))];
  const vendidosRecientemente = new Set<string>();
  for (const item of itemsVenta30 as any[]) {
    const pid = item.producto_variantes?.producto_id;
    if (pid) vendidosRecientemente.add(pid);
  }
  const productosSinRotacion = idsConStock.filter((pid) => !vendidosRecientemente.has(pid));

  // Top vendidos (últimos 90 días)
  const topMap: Record<string, { cantidad: number; monto: number }> = {};
  for (const item of itemsVenta90 as any[]) {
    const nombre = item.producto_variantes?.productos?.nombre ?? "—";
    if (!topMap[nombre]) topMap[nombre] = { cantidad: 0, monto: 0 };
    topMap[nombre].cantidad += Number(item.cantidad);
    topMap[nombre].monto += Number(item.subtotal);
  }
  const topVendidosData = Object.entries(topMap).map(([nombre, v]) => ({ nombre, ...v }));

  return (
    <div>
      <h1 className="mb-6 flex items-center gap-2 text-2xl font-semibold">
        <LayoutDashboard className="text-violet-600" size={22} /> Dashboard
      </h1>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:w-80">
        <div className="card py-3">
          <p className="text-xs text-neutral-500">Ventas hoy</p>
          <p className="mt-1 text-lg font-semibold">${formatearMoneda(totalHoy)}</p>
        </div>
        <div className="card py-3">
          <p className="text-xs text-neutral-500">Ventas del mes</p>
          <p className="mt-1 text-lg font-semibold">${formatearMoneda(totalMes)}</p>
        </div>
      </div>

      <div className="mb-6">
        <p className="mb-3 text-sm font-medium text-neutral-500">Prioridades</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Link href="/presupuestos" className="card block hover:bg-neutral-50">
            <p className="text-xs text-neutral-500">Presupuestos pendientes</p>
            <p className="mt-1 text-2xl font-semibold text-neutral-700">{pendientes?.length ?? 0}</p>
          </Link>
          <Link href="/stock" className="card block hover:bg-neutral-50">
            <p className="text-xs text-neutral-500">Sin stock</p>
            <p className="mt-1 text-2xl font-semibold text-red-600">{sinStock.length}</p>
          </Link>
          <Link href="/stock" className="card block hover:bg-neutral-50">
            <p className="text-xs text-neutral-500">Stock bajo mínimo</p>
            <p className="mt-1 text-2xl font-semibold text-amber-600">{bajoMinimo.length}</p>
          </Link>
          <Link href="/clientes/deuda-vencida" className="card block hover:bg-neutral-50">
            <p className="text-xs text-neutral-500">Clientes deuda vencida</p>
            <p className="mt-1 text-2xl font-semibold text-red-600">{clientesDeudaVencida.length}</p>
          </Link>
          <Link href="/productos/sin-rotacion" className="card block hover:bg-neutral-50">
            <p className="text-xs text-neutral-500">Productos sin rotación</p>
            <p className="mt-1 text-2xl font-semibold text-amber-600">{productosSinRotacion.length}</p>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EmbarquesWidget embarquesIniciales={embarques ?? []} />
        <TopVendidosWidget datos={topVendidosData} />
      </div>
    </div>
  );
}
