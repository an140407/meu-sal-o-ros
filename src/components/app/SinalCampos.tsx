import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FORMAS, type Forma } from "@/lib/format";
import { RECEBEDORES, valorParaCampo, type Recebedor } from "@/lib/pagamentos";
import { cn } from "@/lib/utils";

/** O sinal como digitado no formulário (valor em texto). */
export type SinalForm = { valor: string; forma: Forma; recebedor: Recebedor };

/** Formulário vazio: o valor começa no sinal padrão dos Ajustes (se houver), em Pix, com a Ana. */
export const sinalFormInicial = (padrao: number | string | null | undefined): SinalForm => {
  const v = Number(padrao);
  return { valor: padrao != null && v > 0 ? valorParaCampo(v) : "", forma: "pix", recebedor: "ana" };
};

/** Valor, forma e quem recebeu o sinal (mesmo visual do pagamento ao concluir). */
export function SinalCampos({ value, onChange, dona }: { value: SinalForm; onChange: (v: SinalForm) => void; dona: string }) {
  const id = useId();
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor={`${id}-valor`}>Valor do sinal</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
          <Input
            id={`${id}-valor`}
            className="h-12 pl-10 text-base tabular-nums"
            inputMode="decimal"
            placeholder="0,00"
            value={value.valor}
            onChange={(e) => onChange({ ...value, valor: e.target.value })}
          />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Forma do sinal">
        {FORMAS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="radio"
            aria-checked={value.forma === f.value}
            onClick={() => onChange({ ...value, forma: f.value })}
            className={cn(
              "h-11 rounded-xl border text-sm font-medium transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              value.forma === f.value ? "border-primary bg-primary font-semibold text-primary-foreground" : "bg-card",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Quem recebeu o sinal">
        {RECEBEDORES.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={value.recebedor === r}
            onClick={() => onChange({ ...value, recebedor: r })}
            className={cn(
              "flex h-11 items-center justify-center gap-1.5 rounded-xl border text-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              value.recebedor === r ? "border-foreground/70 bg-foreground/[0.06] font-semibold" : "bg-card text-muted-foreground",
            )}
          >
            <span aria-hidden className={cn("size-2.5 rounded-[3px]", r === "ana" ? "bg-parte-ana" : "bg-parte-dona")} />
            {r === "ana" ? "Ana" : dona} recebeu
          </button>
        ))}
      </div>
    </div>
  );
}
