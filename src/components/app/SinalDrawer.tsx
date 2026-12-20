import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { SinalCampos, sinalFormInicial, type SinalForm } from "./SinalCampos";
import { useConfig, type Atendimento } from "@/lib/data";
import { brl, dataBR, hojeISO, horaHM } from "@/lib/format";
import { valorParaCampo } from "@/lib/pagamentos";
import { colunasDoSinal, sinalAtivo, validarSinal } from "@/lib/sinal";
import { mensagemErro } from "@/lib/erros";

/** Registrar, corrigir ou tirar o sinal de um agendamento. */
export function SinalDrawer({ atendimento: a, onClose }: { atendimento: Atendimento | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: cfg } = useConfig();
  const dona = cfg?.nome_dona ?? "Simone";
  const atual = a ? sinalAtivo(a) : null;
  const [f, setF] = useState<SinalForm>(sinalFormInicial(null));
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!a) return;
    const s = sinalAtivo(a);
    setF(s ? { valor: valorParaCampo(s.valor), forma: s.forma, recebedor: s.recebedor } : sinalFormInicial(cfg?.sinal_padrao));
    // Só ao abrir: o padrão dos Ajustes não deve apagar o que a Ana está digitando.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!a) return;
    const v = validarSinal(f.valor, Number(a.valor_bruto));
    if ("erro" in v) return void toast.error(v.erro);
    setSalvando(true);
    const { error } = await supabase
      .from("atendimentos")
      .update(colunasDoSinal({ valor: v.valor, forma: f.forma, recebedor: f.recebedor, em: atual?.em ?? null }, hojeISO()))
      .eq("id", a.id);
    setSalvando(false);
    if (error) return void toast.error(mensagemErro(error, "Não foi possível salvar o sinal."));
    toast.success(atual ? "Sinal atualizado" : `Sinal de ${brl(v.valor)} registrado`);
    qc.invalidateQueries({ queryKey: ["atendimentos"] });
    onClose();
  }

  async function remover() {
    if (!a || !atual) return;
    const antes = {
      sinal_valor: atual.valor, sinal_forma: atual.forma, sinal_recebedor: atual.recebedor, sinal_em: atual.em, sinal_devolvido_em: null,
    };
    const id = a.id;
    setSalvando(true);
    const { error } = await supabase.from("atendimentos").update(colunasDoSinal(null, hojeISO())).eq("id", id);
    setSalvando(false);
    if (error) return void toast.error(mensagemErro(error, "Não foi possível remover o sinal."));
    qc.invalidateQueries({ queryKey: ["atendimentos"] });
    onClose();
    toast.success("Sinal removido", {
      action: {
        label: "Desfazer",
        onClick: async () => {
          const { error: e } = await supabase.from("atendimentos").update(antes).eq("id", id);
          if (e) return void toast.error("Não foi possível desfazer.");
          qc.invalidateQueries({ queryKey: ["atendimentos"] });
        },
      },
    });
  }

  return (
    <Drawer open={!!a} onOpenChange={(o) => !o && !salvando && onClose()}>
      <DrawerContent className="max-h-[92vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display text-2xl">{atual ? "Editar sinal" : "Registrar sinal"}</DrawerTitle>
          <DrawerDescription className="truncate">
            {a ? `${a.clientes?.nome ?? "—"} · ${dataBR(a.data).slice(0, 5)}${a.hora ? ` · ${horaHM(a.hora)}` : ""} · total ${brl(a.valor_bruto)}` : ""}
          </DrawerDescription>
        </DrawerHeader>
        <form onSubmit={salvar} className="space-y-4 overflow-y-auto px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          <SinalCampos value={f} onChange={setF} dona={dona} />
          <p className="text-xs text-muted-foreground">
            Ao concluir, o sinal já entra como a primeira parte do pagamento. Se a cliente faltar, ele fica e entra na divisão.
          </p>
          <Button type="submit" size="xl" disabled={salvando}>{salvando ? "Salvando..." : "Salvar sinal"}</Button>
          {atual && (
            <Button type="button" variant="ghost" className="h-12 w-full text-destructive" disabled={salvando} onClick={remover}>
              <Trash2 /> Remover sinal
            </Button>
          )}
        </form>
      </DrawerContent>
    </Drawer>
  );
}
