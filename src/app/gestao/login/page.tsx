"use client";

import { useActionState } from "react";
import { entrar } from "../actions";
import { Aviso } from "@/components/ui";

export default function Login() {
  const [estado, acao, pendente] = useActionState(entrar, null);
  return (
    <div className="mx-auto max-w-sm">
      <form action={acao} className="cartao space-y-4">
        <h2 className="text-xl font-bold">Gestão · Organizadores</h2>
        <label className="block">
          <span className="rotulo">E-mail</span>
          <input name="email" type="email" required className="campo" autoComplete="username" />
        </label>
        <label className="block">
          <span className="rotulo">Senha</span>
          <input name="senha" type="password" required className="campo" autoComplete="current-password" />
        </label>
        {estado && !estado.ok && <Aviso tipo="erro">{estado.mensagem}</Aviso>}
        <button className="btn-primario w-full" disabled={pendente}>{pendente ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}
