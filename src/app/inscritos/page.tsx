import { Busca } from "./busca";
import { Aviso } from "@/components/ui";

export default async function PaginaInscritos(props: PageProps<"/inscritos">) {
  const sp = await props.searchParams;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {sp.erro === "link" && (
        <Aviso tipo="erro">Este link de acesso expirou ou já foi substituído. Busque a inscrição e peça um novo link.</Aviso>
      )}
      <div className="cartao">
        <h2 className="text-xl font-bold">Acompanhar inscrição</h2>
        <p className="mt-1 text-sm text-slate-600">
          Busque pelo número da inscrição, pelo CPF do acampante ou pelo nome e sobrenome. Para ver os detalhes e continuar, o
          acesso é liberado neste aparelho ou pelo link enviado ao e-mail da inscrição.
        </p>
        <Busca />
      </div>
    </div>
  );
}
