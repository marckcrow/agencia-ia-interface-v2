CREATE TYPE public.papel_app AS ENUM ('diretor');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.papel_app NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Usuário lê os próprios papéis" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.papel_app)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE TYPE public.status_conteudo AS ENUM ('rascunho','em_revisao','aprovado','agendado','publicado','falhou','cancelado');

CREATE TABLE public.conteudos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id text NOT NULL CHECK (produto_id IN ('ia-na-pratica','voce-sabia','poder-50')),
  titulo text NOT NULL CHECK (char_length(btrim(titulo)) BETWEEN 1 AND 160),
  tipo text NOT NULL CHECK (char_length(btrim(tipo)) BETWEEN 1 AND 60),
  agente text NULL CHECK (agente IS NULL OR agente ~ '^A[1-8]$'),
  resumo text,
  status public.status_conteudo NOT NULL DEFAULT 'em_revisao',
  origem text NOT NULL DEFAULT 'manual',
  criado_por uuid REFERENCES auth.users(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.conteudos TO authenticated;
GRANT ALL ON public.conteudos TO service_role;
ALTER TABLE public.conteudos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Diretor lê conteúdos" ON public.conteudos FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'diretor'));
CREATE POLICY "Diretor registra conteúdo" ON public.conteudos FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'diretor') AND criado_por = auth.uid() AND status = 'em_revisao' AND origem = 'manual');

CREATE TABLE public.decisoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conteudo_id uuid NOT NULL REFERENCES public.conteudos(id) ON DELETE RESTRICT,
  decisao text NOT NULL CHECK (decisao IN ('aprovar','ajustes','rejeitar')),
  status_anterior public.status_conteudo NOT NULL,
  status_novo public.status_conteudo NOT NULL,
  orientacoes text,
  decidido_por uuid REFERENCES auth.users(id),
  decidido_por_email text,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.decisoes TO authenticated;
GRANT ALL ON public.decisoes TO service_role;
ALTER TABLE public.decisoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Diretor lê decisões" ON public.decisoes FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'diretor'));

CREATE OR REPLACE FUNCTION public.registrar_decisao(_conteudo_id uuid, _decisao text, _orientacoes text)
RETURNS public.status_conteudo LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _atual public.status_conteudo;
  _novo public.status_conteudo;
  _email text;
  _ori text := NULLIF(btrim(coalesce(_orientacoes,'')), '');
BEGIN
  IF _uid IS NULL OR NOT public.has_role(_uid,'diretor') THEN
    RAISE EXCEPTION 'Apenas diretores podem registrar decisões';
  END IF;
  IF _decisao NOT IN ('aprovar','ajustes','rejeitar') THEN
    RAISE EXCEPTION 'Decisão inválida';
  END IF;
  IF _decisao IN ('ajustes','rejeitar') AND _ori IS NULL THEN
    RAISE EXCEPTION 'Informe as orientações para esta decisão';
  END IF;
  SELECT status INTO _atual FROM public.conteudos WHERE id = _conteudo_id FOR UPDATE;
  IF _atual IS NULL OR _atual <> 'em_revisao' THEN
    RAISE EXCEPTION 'Este conteúdo não está aguardando decisão';
  END IF;
  _novo := CASE _decisao WHEN 'aprovar' THEN 'aprovado' WHEN 'ajustes' THEN 'rascunho' ELSE 'cancelado' END;
  SELECT email INTO _email FROM auth.users WHERE id = _uid;
  UPDATE public.conteudos SET status = _novo, atualizado_em = now() WHERE id = _conteudo_id;
  INSERT INTO public.decisoes (conteudo_id, decisao, status_anterior, status_novo, orientacoes, decidido_por, decidido_por_email)
  VALUES (_conteudo_id, _decisao, _atual, _novo, _ori, _uid, _email);
  RETURN _novo;
END $$;

CREATE OR REPLACE FUNCTION public.reenviar_para_revisao(_conteudo_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _atual public.status_conteudo;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'diretor') THEN
    RAISE EXCEPTION 'Apenas diretores podem reenviar conteúdos';
  END IF;
  SELECT status INTO _atual FROM public.conteudos WHERE id = _conteudo_id FOR UPDATE;
  IF _atual IS NULL OR _atual <> 'rascunho' THEN
    RAISE EXCEPTION 'Só rascunhos podem ser reenviados para revisão';
  END IF;
  UPDATE public.conteudos SET status = 'em_revisao', atualizado_em = now() WHERE id = _conteudo_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.registrar_decisao(uuid,text,text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reenviar_para_revisao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_decisao(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reenviar_para_revisao(uuid) TO authenticated;