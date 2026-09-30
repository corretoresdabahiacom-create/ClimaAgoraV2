// Texto dos Termos — o mesmo na tela de aceite e na leitura depois do
// aceite (Minha conta e rodapé "Fontes dos dados").
export function TermsBody() {
  return (
    <>
      <div>
        <p className="text-white/90 font-semibold mb-1">1. Aceitação dos Termos</p>
        <p>
          Ao criar uma conta e utilizar o ClimaAgora ("Aplicativo"), você concorda
          integralmente com estes Termos e Condições. Se não concordar com qualquer
          parte deste documento, não utilize o Aplicativo.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">2. O que é o ClimaAgora</p>
        <p>
          O ClimaAgora exibe previsões meteorológicas obtidas da API pública do{" "}
          <strong className="text-white/90">Open-Meteo</strong>, avisos meteorológicos
          oficiais do <strong className="text-white/90">INMET</strong> (Instituto
          Nacional de Meteorologia) — quando a API do INMET não responde, usamos a cópia
          pública desses mesmos avisos publicada pelo radarmeteorologico.com.br —, dados de maré calculados a partir de constantes
          harmônicas científicas publicadas, notícias de fontes jornalísticas reais, e
          outras informações de fontes públicas identificadas dentro do próprio
          Aplicativo. Nenhum dado exibido é gerado artificialmente: quando uma
          informação não está disponível, o Aplicativo informa isso claramente em vez
          de estimar ou inventar um valor.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">
          3. Ausência de Garantia — Previsão Não é Certeza
        </p>
        <p>
          Previsões meteorológicas são estimativas probabilísticas baseadas em
          modelos científicos, e não fatos garantidos. <strong className="text-white/90">
          Condições reais podem divergir significativamente do que é exibido</strong>,
          a qualquer momento e sem aviso prévio, devido à natureza caótica e
          imprevisível da atmosfera. O mesmo se aplica a dados de maré, alertas,
          qualidade do ar e quaisquer outras informações apresentadas.
        </p>
        <p className="mt-2">
          <strong className="text-white/90">
            O usuário não deve, em nenhuma hipótese, basear-se exclusivamente nas
            informações fornecidas pelo Aplicativo para tomar decisões que envolvam
            risco à vida, à saúde, ao patrimônio ou a atividades profissionais
            (incluindo, sem limitação, navegação marítima, atividades agrícolas,
            pesca, esportes ao ar livre, viagens ou evacuação em situações de
            emergência).
          </strong>{" "}
          Antes de qualquer decisão com consequências reais, o usuário deve consultar
          fontes oficiais adicionais — como a Defesa Civil (telefone 199), a Marinha
          do Brasil, o INMET diretamente, ou autoridades locais competentes.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">4. Limitação de Responsabilidade</p>
        <p>
          Na máxima extensão permitida pela legislação aplicável, o desenvolvedor do
          Aplicativo, a empresa à qual o Aplicativo pertence, seus sócios,
          administradores societários, <strong className="text-white/90">o(s)
          administrador(es) operacional(is) do Aplicativo</strong> (responsáveis por
          moderação, suporte e gestão de conteúdo dentro do painel administrativo),
          funcionários, representantes e parceiros comerciais ou técnicos (incluindo,
          sem limitação, provedores de dados como Open-Meteo, INMET, NewsData.io e
          Firebase) <strong className="text-white/90">
          não se responsabilizam por quaisquer danos diretos, indiretos, incidentais,
          consequenciais ou de qualquer outra natureza</strong> decorrentes de:
        </p>
        <ul className="list-disc list-inside mt-1.5 flex flex-col gap-1">
          <li>decisões tomadas pelo usuário com base nas informações do Aplicativo;</li>
          <li>imprecisão, atraso, indisponibilidade ou interrupção de dados exibidos;</li>
          <li>falhas técnicas de fontes de dados de terceiros fora do controle do
            desenvolvedor;</li>
          <li>uso indevido ou não autorizado do Aplicativo por terceiros;</li>
          <li>ações de moderação realizadas de boa-fé pelo administrador operacional
            (ver Seção 4.1).</li>
        </ul>
        <p className="mt-2">
          O Aplicativo é fornecido "no estado em que se encontra" ("as is"), sem
          garantias de qualquer tipo, expressas ou implícitas, quanto à precisão,
          confiabilidade ou disponibilidade contínua das informações.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">
          4.1. Suspensão, Bloqueio e Exclusão de Conta
        </p>
        <p>
          O Aplicativo se reserva o direito de <strong className="text-white/90">
          suspender, bloquear ou excluir permanentemente</strong> qualquer conta, a
          critério exclusivo do administrador operacional, em casos de violação
          destes Termos, uso indevido ou atividade suspeita de segurança. Essa decisão
          pode ocorrer sem aviso prévio quando houver risco de segurança, e não gera
          direito a indenização ou compensação de qualquer natureza ao usuário afetado.
          Independentemente disso, o próprio titular pode excluir a sua conta a
          qualquer momento (Seção 5.6).
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">4.2. Indenização</p>
        <p>
          O usuário concorda em <strong className="text-white/90">indenizar e
          isentar de responsabilidade</strong> o desenvolvedor, a empresa, seus
          sócios, administradores (societários e operacionais) e parceiros, contra
          quaisquer reclamações, danos ou despesas (incluindo honorários advocatícios
          razoáveis) decorrentes do uso indevido do Aplicativo pelo usuário ou da
          violação destes Termos por parte dele.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">4.3. Notificações Push</p>
        <p>
          O Aplicativo pode, mediante sua permissão explícita, enviar notificações
          push ao seu dispositivo (alertas oficiais do INMET ou mensagens da
          administração). <strong className="text-white/90">Essas notificações
          podem atrasar, falhar ou não chegar</strong> por motivos fora do controle
          do desenvolvedor — conexão de internet, configurações de economia de
          bateria do aparelho, ou o navegador estar completamente fechado. Não é um
          mecanismo garantido de comunicação.
        </p>
        <p className="mt-1.5">
          O usuário não deve usar notificações push como única fonte para decisões
          de segurança. Em situação de risco real, deve consultar a Defesa Civil
          (199) ou o INMET diretamente. O desenvolvedor, a empresa e os
          administradores não se responsabilizam por falha no recebimento de
          notificações. O usuário pode desativar essa funcionalidade a qualquer
          momento dentro do próprio Aplicativo.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">
          5. Proteção de Dados Pessoais (LGPD)
        </p>
        <p>
          O tratamento de dados pessoais realizado pelo ClimaAgora observa a{" "}
          <strong className="text-white/90">
            Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD)
          </strong>
          . O ClimaAgora é o controlador dos dados descritos abaixo. O canal do
          encarregado pelo tratamento de dados pessoais é o e-mail{" "}
          <a href="mailto:admmeuarmazem@gmail.com" className="text-sky-300 underline">
            admmeuarmazem@gmail.com
          </a>
          .
        </p>

        <p className="mt-2 text-white/85 font-medium">5.1. Dados que guardamos na sua conta</p>
        <ul className="list-disc list-inside mt-1 flex flex-col gap-1">
          <li>e-mail, identificador da conta, forma de login (e-mail e senha ou Google) e data de cadastro;</li>
          <li>registro do aceite destes Termos (versão, data e hora);</li>
          <li>
            <strong className="text-white/90">cidades favoritas</strong>: nome, estado, código do
            município e as coordenadas (latitude e longitude) de cada cidade salva. Ou seja, a
            localização de cada favorito fica guardada na sua conta até você removê-lo, e é usada
            para verificar os alertas do INMET e enviar notificações;
          </li>
          <li>preferências de alerta (chuva, UV, calor e frio), sequência de dias de uso e conquistas;</li>
          <li>hora do último uso, atualizada a cada 5 minutos com o app aberto (mostra quem está online no painel da administração);</li>
          <li>se você ativar notificações: o código técnico (token) de cada aparelho e a lista dos alertas já enviados, para não repetir.</li>
        </ul>

        <p className="mt-2 text-white/85 font-medium">5.2. Sua localização atual</p>
        <p>
          Com a sua permissão, as coordenadas do aparelho são enviadas ao nosso servidor a cada
          consulta, para buscar o clima e os alertas do lugar. Essa localização atual não é
          gravada na sua conta — só as cidades que você mesmo salvar como favoritas (item 5.1).
        </p>

        <p className="mt-2 text-white/85 font-medium">5.3. Para que usamos</p>
        <p>
          Para permitir o login, mostrar o clima e os alertas do lugar escolhido, enviar as
          notificações que você ativou, manter a segurança do serviço e prestar suporte. Não
          vendemos, alugamos nem compartilhamos seus dados para publicidade. Bases legais:
          execução destes Termos (conta e funções do app), seu consentimento (localização e
          notificações, que você pode retirar a qualquer momento) e legítimo interesse
          (segurança e prevenção de abuso).
        </p>

        <p className="mt-2 text-white/85 font-medium">5.4. Empresas que recebem dados e para quê</p>
        <ul className="list-disc list-inside mt-1 flex flex-col gap-1">
          <li>
            <strong className="text-white/90">Google (Firebase)</strong> — login (incluindo
            "Continuar com Google"), banco de dados da conta e envio de notificações. Recebe
            todos os dados do item 5.1.
          </li>
          <li>
            <strong className="text-white/90">Cloudflare</strong> — hospedagem do site e do
            servidor do app. Recebe o endereço IP, o tipo de navegador e as consultas feitas
            (coordenadas e cidades pesquisadas).
          </li>
          <li>
            <strong className="text-white/90">Serviço de notificações do seu navegador</strong>{" "}
            (Google, Apple, Mozilla ou Microsoft, conforme o aparelho) — recebe o token e o
            texto de cada notificação, só se você ativar.
          </li>
          <li>
            <strong className="text-white/90">Fontes de dados</strong> — recebem do nosso
            servidor só o necessário para cada consulta, sem seu e-mail, nome ou IP: Open-Meteo
            (coordenadas e nome da cidade pesquisada), OpenStreetMap (coordenadas), IBGE
            (sigla do estado), INMET e InfoDengue (código do município), NewsData.io (nome da
            cidade e estado) e radarmeteorologico.com.br (sigla do estado).
          </li>
          <li>
            <strong className="text-white/90">Sites que hospedam as imagens dos anúncios</strong>{" "}
            — a imagem de cada anúncio é carregada direto do endereço informado pelo
            anunciante, e esse site recebe o seu endereço IP e o tipo de navegador (Seção 7).
          </li>
        </ul>
        <p className="mt-1.5">
          Google e Cloudflare podem processar os dados fora do Brasil, em países como os
          Estados Unidos, com as garantias contratuais que adotam para essa transferência.
          Várias fontes de dados (Open-Meteo, OpenStreetMap, NewsData.io) e os sites dos
          anúncios também ficam no exterior (LGPD, art. 33).
        </p>

        <p className="mt-2 text-white/85 font-medium">5.5. Acesso da administração</p>
        <p>
          O(s) administrador(es) operacional(is) do Aplicativo têm acesso técnico a todos os
          dados da conta guardados no banco (item 5.1). O painel da administração mostra
          e-mail, data de cadastro, hora do último uso e situação da conta, e esse acesso é
          usado exclusivamente para suporte, moderação e comunicação com usuários. As ações
          da administração sobre contas ficam registradas.
        </p>

        <p className="mt-2 text-white/85 font-medium">5.6. Por quanto tempo e seus direitos</p>
        <p>
          Os dados ficam guardados enquanto a conta existir. Você pode excluir a conta a
          qualquer momento em <strong className="text-white/90">Minha conta</strong> (ícone de
          pessoa no topo da tela) <strong className="text-white/90">→ Excluir minha
          conta</strong>, ou na tela de aceite destes Termos: o cadastro, os favoritos, as preferências e os tokens de notificação
          são apagados na hora. Registros de ações da administração sobre a conta e avisos enviados
          a ela podem ser mantidos pelo tempo necessário para cumprir obrigações legais e
          defender direitos.
          Você também pode pedir acesso, correção ou portabilidade dos seus dados, e retirar
          o consentimento de localização e notificações nas configurações do aparelho ou pelo
          e-mail do encarregado acima.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">
          6. Propriedade Intelectual
        </p>
        <p>
          O código-fonte, design, identidade visual, marca "ClimaAgora" e demais
          elementos técnicos e criativos do Aplicativo são de propriedade exclusiva
          do desenvolvedor e/ou da empresa à qual o Aplicativo pertence, protegidos
          pela legislação de direitos autorais e propriedade industrial brasileira e
          internacional. É proibida a cópia, reprodução, engenharia reversa,
          distribuição ou criação de obras derivadas sem autorização expressa por
          escrito. Os dados meteorológicos e de terceiros exibidos permanecem de
          propriedade de suas respectivas fontes originais, citadas dentro do próprio
          Aplicativo.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">7. Publicidade</p>
        <p>
          O Aplicativo pode exibir anúncios inseridos pela administração, sempre
          identificados claramente como conteúdo publicitário. A presença de um
          anúncio não representa endosso, parceria ou garantia de qualidade do
          produto/serviço anunciado pelo desenvolvedor, pela empresa ou por seus
          parceiros. A imagem do anúncio é carregada direto do site do anunciante, que
          recebe o seu endereço IP e o tipo de navegador; ao tocar no anúncio, você vai
          para o site do anunciante, com as regras de privacidade dele.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">8. Alterações destes Termos</p>
        <p>
          Estes Termos podem ser atualizados a qualquer momento. Alterações
          relevantes exigirão novo aceite por parte do usuário antes de continuar
          utilizando o Aplicativo — identificado pelo número de versão exibido no
          topo deste documento.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">9. Foro</p>
        <p>
          Fica eleito o foro da <strong className="text-white/90">Comarca de
          Salvador, Estado da Bahia</strong>, para dirimir quaisquer controvérsias
          decorrentes destes Termos, com renúncia expressa a qualquer outro, por mais
          privilegiado que seja.
        </p>
      </div>

      <div>
        <p className="text-white/90 font-semibold mb-1">10. Contato, Suporte e Encarregado de Dados</p>
        <p>
          Dúvidas sobre estes Termos, solicitações do titular de dados pessoais (LGPD)
          ou suporte técnico podem ser enviados para o canal do encarregado:{" "}
          <a href="mailto:admmeuarmazem@gmail.com" className="text-sky-300 underline">
            admmeuarmazem@gmail.com
          </a>
        </p>
      </div>

      <p className="text-[11px] text-white/45 border-t border-white/10 pt-3">
        Este documento é um modelo geral e não substitui aconselhamento jurídico
        individualizado.
      </p>
    </>
  );
}
