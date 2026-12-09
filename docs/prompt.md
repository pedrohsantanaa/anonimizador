Atue como um desenvolvedor Full Stack Sênior, especialista em JavaScript, segurança da informação, privacidade de dados e conformidade com a Lei Geral de Proteção de Dados (LGPD).

Desenvolva uma aplicação web chamada **AnonimizaDoc**, cujo objetivo é identificar e anonimizar dados pessoais e dados pessoais sensíveis presentes em documentos, permitindo que o usuário faça o download do documento anonimizado.

## 1. Objetivo do sistema

Criar uma ferramenta de anonimização documental que permita:

1. Fazer upload de documentos.
2. Extrair o conteúdo dos arquivos.
3. Identificar dados pessoais e dados pessoais sensíveis.
4. Anonimizar automaticamente as informações identificadas.
5. Apresentar uma pré-visualização do documento anonimizado.
6. Permitir revisão manual das informações.
7. Gerar e baixar o documento anonimizado.
8. Garantir que nenhum documento ou informação processada seja armazenado ou enviado para servidores externos.

## 2. Tecnologias obrigatórias

Utilizar exclusivamente tecnologias executadas no navegador:

- HTML5.
- CSS3.
- JavaScript moderno (ES6+).
- PDF.js para leitura de PDFs.
- Mammoth.js ou docx.js para manipulação de documentos DOCX.
- jsPDF ou biblioteca equivalente para geração de PDF.
- Biblioteca compatível com geração e edição de DOCX.

Não utilizar backend, banco de dados, APIs externas de inteligência artificial ou serviços de armazenamento em nuvem.

As bibliotecas devem ser armazenadas localmente no projeto, evitando dependência de CDNs em produção.

## 3. Tipos de documentos aceitos

Implementar suporte para:

- PDF.
- DOCX.
- TXT.

Permitir arquivos de até 20 MB, com validação de extensão, MIME type e conteúdo real do arquivo.

O sistema deverá identificar PDFs digitais e PDFs digitalizados.

Para documentos digitalizados, implementar OCR local utilizando Tesseract.js, com suporte ao idioma português (por).

## 4. Identificação dos dados pessoais

A aplicação deverá identificar e anonimizar as seguintes categorias:

### Dados pessoais

- Nome completo.
- CPF.
- RG.
- CNPJ, quando relacionado a pessoa identificável.
- Data de nascimento.
- Endereço residencial.
- CEP.
- Telefone.
- E-mail.
- Número de matrícula.
- Número de documentos de identificação.
- Dados bancários.
- Informações de localização.
- Identificadores pessoais presentes no texto.

### Dados pessoais sensíveis

Com base no artigo 5º, inciso II, da LGPD:

- Origem racial ou étnica.
- Convicção religiosa.
- Opinião política.
- Filiação a sindicato.
- Filiação a organização de caráter religioso, filosófico ou político.
- Dados referentes à saúde.
- Dados referentes à vida sexual.
- Dados genéticos.
- Dados biométricos vinculados a uma pessoa natural.

Também identificar informações que permitam inferir indiretamente essas categorias.

## 5. Motor de anonimização

Criar um motor modular de identificação e anonimização.

Utilizar:

- Expressões regulares para documentos e identificadores.
- Validação de CPF e CNPJ.
- Reconhecimento de entidades nomeadas (NER).
- Análise de contexto.
- Dicionários de termos.
- OCR para documentos digitalizados.
- Regras específicas para cada categoria de informação.

Não depender exclusivamente de expressões regulares.

Criar um sistema de classificação das informações identificadas.

Exemplo:

| Categoria | Substituição |
|---|---|
| Nome | [NOME] |
| CPF | [CPF] |
| RG | [RG] |
| E-mail | [EMAIL] |
| Telefone | [TELEFONE] |
| Endereço | [ENDEREÇO] |
| Dados de saúde | [DADO DE SAÚDE] |
| Dados religiosos | [DADO RELIGIOSO] |
| Dados biométricos | [DADO BIOMÉTRICO] |
| Dados genéticos | [DADO GENÉTICO] |
| Dados políticos | [DADO POLÍTICO] |

Criar um mecanismo para manter a consistência das substituições.

Exemplo:

Se o nome "Maria Oliveira" aparecer dez vezes, todas as ocorrências deverão ser substituídas pelo mesmo marcador.

Não realizar substituições que comprometam palavras ou números que não sejam dados pessoais.

## 6. Preservação da estrutura original

Este requisito é fundamental.

O sistema deverá preservar, sempre que tecnicamente possível:

- Cabeçalhos.
- Rodapés.
- Tabelas.
- Parágrafos.
- Fontes.
- Cores.
- Negrito e itálico.
- Imagens.
- Numeração de páginas.
- Margens.
- Espaçamentos.
- Estrutura geral do documento.

Regras:

- DOCX de entrada deve gerar DOCX anonimizado.
- PDF de entrada deve gerar PDF anonimizado.
- TXT de entrada deve gerar TXT anonimizado.

Não converter automaticamente todos os arquivos para texto simples.

No caso de PDF, implementar anonimização efetiva do conteúdo original, incluindo remoção de textos, metadados e informações ocultas pertinentes.

Não utilizar apenas tarjas visuais sobre o conteúdo original. Garantir que os dados cobertos não possam ser recuperados por seleção de texto, pesquisa, cópia ou extração do PDF.

Se não for possível garantir a preservação e a remoção efetiva de determinado conteúdo, informar claramente ao usuário.

## 7. Interface do usuário

Criar uma interface moderna, minimalista e responsiva.

Nome: AnonimizaDoc.

Identidade visual:

- Azul escuro como cor principal.
- Azul claro como cor secundária.
- Fundo branco ou cinza claro.
- Aparência profissional e institucional.
- Ícones intuitivos.
- Boa experiência em computadores e dispositivos móveis.

A tela principal deverá conter:

### Cabeçalho

- Logotipo AnonimizaDoc.
- Descrição: "Anonimização inteligente de documentos com foco na LGPD".

### Área de upload

- Botão para selecionar arquivo.
- Área para arrastar e soltar arquivos.
- Exibição do nome e tamanho do documento.
- Validação do formato.

### Área de processamento

Exibir as etapas:

1. Lendo documento.
2. Extraindo informações.
3. Identificando dados pessoais.
4. Identificando dados sensíveis.
5. Aplicando anonimização.
6. Preparando documento para download.

### Painel de resultados

Apresentar:

- Quantidade de dados pessoais identificados.
- Quantidade de dados sensíveis identificados.
- Categorias encontradas.
- Pré-visualização do documento anonimizado.
- Opção de editar manualmente o resultado.

### Revisão manual

Permitir:

- Visualizar os dados identificados.
- Confirmar ou rejeitar uma identificação.
- Adicionar informações que não foram identificadas automaticamente.
- Selecionar categorias que devem ser anonimizadas.
- Aplicar anonimização manual.

### Download

Disponibilizar:

- Baixar DOCX.
- Baixar PDF.
- Baixar TXT, quando aplicável.

## 8. Privacidade e segurança — requisito crítico

A aplicação deverá funcionar integralmente no navegador.

Regras obrigatórias:

1. Não enviar documentos para servidores.
2. Não armazenar documentos em banco de dados.
3. Não utilizar APIs externas para processamento.
4. Não utilizar serviços externos de OCR ou IA.
5. Não salvar conteúdo em localStorage.
6. Não salvar conteúdo em sessionStorage.
7. Não utilizar IndexedDB para armazenar documentos.
8. Não criar histórico de documentos processados.
9. Não registrar conteúdo documental em logs.
10. Não transmitir conteúdo por telemetria ou analytics.
11. Liberar recursos temporários e URLs Blob após a utilização.
12. Implementar botão para limpar completamente os dados mantidos pela aplicação.
13. Implementar Content Security Policy.
14. Armazenar as dependências necessárias localmente.
15. Não permitir que o documento original seja enviado para qualquer serviço externo.

O sistema deverá apresentar uma mensagem clara:

"Seus documentos são processados localmente no seu navegador. Nenhum conteúdo é enviado ou armazenado em servidores externos."

Diferenciar explicitamente o processamento local do armazenamento persistente.

## 9. Base legal

Utilizar a Lei nº 13.709/2018 (LGPD) como referência.

Considerar especialmente:

- Art. 5º, I — dado pessoal.
- Art. 5º, II — dado pessoal sensível.
- Art. 5º, XI — anonimização.
- Art. 6º — princípios da LGPD.
- Art. 12 — dados anonimizados.
- Art. 46 — segurança e proteção dos dados pessoais.

Criar uma seção informativa chamada "Sobre a LGPD", explicando as categorias de dados e o conceito de anonimização.

Não afirmar que a ferramenta garante conformidade integral com a LGPD ou anonimização irreversível.

Apresentar um alerta de que o resultado precisa de revisão humana, especialmente quando houver informações contextuais que permitam reidentificação.

## 10. Arquitetura do projeto

Organizar o código em módulos, evitando concentrar toda a lógica em um único arquivo.

Sugestão:

anonimizadoc/
│
├── index.html
│
├── assets/
│   ├── css/
│   │   └── style.css
│   │
│   ├── js/
│   │   ├── app.js
│   │   ├── fileReader.js
│   │   ├── pdfProcessor.js
│   │   ├── docxProcessor.js
│   │   ├── txtProcessor.js
│   │   ├── ocrProcessor.js
│   │   ├── detectionEngine.js
│   │   ├── anonymizationEngine.js
│   │   ├── reviewManager.js
│   │   ├── exportManager.js
│   │   └── security.js
│   │
│   └── img/
│
├── libs/
│
└── README.md

Ajuste a arquitetura caso necessário, mantendo separação de responsabilidades.

## 11. Testes

Criar testes para verificar:

- Identificação de CPF.
- Identificação de CNPJ.
- Identificação de RG.
- Identificação de e-mails.
- Identificação de telefones.
- Identificação de endereços.
- Identificação de nomes.
- Identificação de dados sensíveis.
- Repetição de nomes no mesmo documento.
- Preservação de tabelas e formatação.
- Anonimização de PDFs.
- Anonimização de documentos digitalizados.
- Geração de DOCX.
- Geração de PDF.
- Ausência de transmissão dos arquivos.
- Limpeza dos dados após o processamento.

Criar documentos fictícios para os testes, sem utilizar dados reais.

## 12. Critérios de aceite

Considerar o projeto concluído somente quando:

1. O usuário conseguir enviar um documento.
2. O sistema identificar dados pessoais e sensíveis.
3. O usuário conseguir revisar os dados identificados.
4. A anonimização ocorrer localmente.
5. O documento original não for transmitido para servidores.
6. O usuário conseguir baixar o arquivo anonimizado no formato correspondente ao original.
7. O resultado não permitir recuperar os dados que foram efetivamente anonimizados.
8. O sistema informar suas limitações quando não conseguir processar algum conteúdo.
9. A interface funcionar em diferentes tamanhos de tela.
10. Os testes principais estiverem funcionando.

## 13. Orientações de execução

Antes de começar:

1. Analise os arquivos existentes no projeto.
2. Identifique o que já está implementado.
3. Preserve funcionalidades que estejam funcionando corretamente.
4. Identifique problemas na arquitetura atual.
5. Apresente um plano de implementação.

Depois, implemente o projeto em etapas.

Não entregue apenas exemplos ou pseudocódigo. Gere os arquivos reais e funcionais.

Não simule funcionalidades que não foram implementadas.

Priorize segurança, privacidade, precisão da identificação e qualidade da anonimização.

Ao finalizar, apresente:
- Estrutura final do projeto.
- Bibliotecas utilizadas.
- Funcionalidades implementadas.
- Limitações conhecidas.
- Instruções para executar localmente.
- Resultado dos testes.

**Objetivo final:** entregar uma ferramenta web institucional, chamada AnonimizaDoc, que permita anonimizar documentos de forma segura, local e prática, auxiliando órgãos públicos e instituições na proteção de dados pessoais e sensíveis conforme a LGPD.