import { progressoMeta } from "@/lib/contador";

// Contador "37/50" com barra de progresso. Serve ao site público e ao painel.
// Ao bater a meta só muda a mensagem (positiva): as inscrições continuam abertas.
export default function ContadorInscricoes({
  total,
  meta,
  publico = false,
}: {
  total: number;
  meta: number;
  publico?: boolean;
}) {
  const p = progressoMeta(total, meta);

  return (
    <div className="w-full">
      <div className="flex items-baseline justify-between gap-3 mb-1.5">
        <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
          {publico ? "Inscritos" : "Inscritos / meta"}
        </span>
        <span className="text-sm font-extrabold text-cenaculo-blue">
          {p.total}
          <span className="text-gray-400 font-bold">/{p.meta}</span>
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={p.meta}
        aria-valuenow={Math.min(p.total, p.meta)}
        aria-label={`${p.total} de ${p.meta} inscritos`}
        className="h-2.5 w-full rounded-full bg-gray-200 overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all ${p.atingida ? "bg-green-500" : "bg-cenaculo-gold"}`}
          style={{ width: `${p.porcentagem}%` }}
        />
      </div>

      <p className={`mt-1.5 text-xs ${p.atingida ? "font-bold text-green-700" : "text-gray-500"}`}>
        {p.atingida
          ? publico
            ? "🎉 Meta atingida! Obrigado a todos. As inscrições continuam abertas."
            : "🎉 Meta atingida! As inscrições continuam abertas."
          : `Faltam ${p.faltam} para a meta`}
      </p>
    </div>
  );
}
