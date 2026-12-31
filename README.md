# Lifing

Dashboard pessoal controlado por voz, em português, feito para o celular (PWA).

## O que faz
- **Gastos por voz:** “gastei 80 no mercado”, “paguei 120 de luz ontem”. Gráfico de pizza por categoria e gastos dos últimos 6 meses.
- **Entradas e saídas:** “recebi 3.000 de salário”, “guardei 200 na poupança”. Resumo do mês em cartões: saldo livre, físico, virtual (banco), receitas e despesas. Entrada falada vai para o banco (Pix), a não ser que você diga “em dinheiro”.
- **Google Agenda:** conectada em Ajustes com o seu ID do cliente, recebe os compromissos ao salvar, com os avisos marcados.
- **Treino:** “supino, primeira série 8 repetições com 20 quilos, segunda série 15 com 30”, “mais uma, 12 com 35”, “30 minutos de esteira”. Volume por dia e comparação semana a semana e mês a mês.
- **Cadastros:** categorias com ícone, teto mensal opcional, editar e excluir. Cada lançamento pode ter o próprio ícone. Também por voz: “criar categoria pet”.
- **Agenda por voz:** “consulta dia 10 às 15h”, “reunião sexta às 14h30”.
- **Leitura:** “começar leitura”, timer de 30 minutos, lembrete diário, “li Dom Casmurro da página 10 à 25” e grifos com página (o timer pausa enquanto você anota).
- **Dinheiro e cartão:** “gastei 80 no mercado no cartão de débito”, “saquei 200”, “depositei 100”, “paguei a fatura”. Saldos em dinheiro e virtual.
- **Hamster:** fica no canto (toque nele para saber o motivo), fica feliz, tranquilo ou triste conforme o saldo e, a cada troca de tela, volta à cara neutra e reage de novo. Dá para escondê-lo em Ajustes.
- **Treino por dia:** a semana em blocos (“Segunda · Peito”); “hoje é treino de costas” troca o grupo.

Todo comando mostra o que foi entendido antes de salvar.

## Colocar no ar (uma vez)
1. Leve o código para a branch `main`.
2. No GitHub: **Settings → Pages → Source: GitHub Actions**.
3. Em **Actions → Publicar no GitHub Pages**, clique em **Run workflow**.
4. O endereço será `https://ismaelpxavier.github.io/lifing/`.

## Instalar no Android
Abra o endereço no **Chrome**, toque em **⋮ → Instalar app** (ou “Adicionar à tela inicial”) e permita microfone e notificações.

## Limites desta primeira versão
- **Avisos:** as notificações do próprio app só são garantidas com ele aberto, porque não há servidor. Para o celular avisar sempre, use o botão **Salvar na Google Agenda**.
- **Voz:** usa o reconhecimento do Chrome, que precisa de internet e envia o áudio ao Google. Sem internet, escreva o comando.
- **Dados:** ficam só no aparelho. Baixe um backup em **Início → Ajustes e backup**.

## Desenvolvimento
Sem dependências. `npm start` abre em `http://localhost:8080`; `npm test` roda os testes.
