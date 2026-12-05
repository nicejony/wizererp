// Supabase entrega como máximo 1000 filas por pedido. Esta función pide de a 1000 hasta traer TODAS las filas.
// Uso: await traerTodo((desde, hasta) => supabase.from("tabla").select("...").order("id").range(desde, hasta))
// Importante: la consulta tiene que tener un .order(...) para que las páginas no se repitan ni se salteen filas.
export async function traerTodo<T = any>(
  construir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: any }>
): Promise<T[]> {
  const TAMANO = 1000;
  const todo: T[] = [];
  for (let desde = 0; ; desde += TAMANO) {
    const { data, error } = await construir(desde, desde + TAMANO - 1);
    if (error) throw new Error(error.message ?? "Error al leer los datos");
    const filas = data ?? [];
    todo.push(...filas);
    if (filas.length < TAMANO) break;
  }
  return todo;
}
