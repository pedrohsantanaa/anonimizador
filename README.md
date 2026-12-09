# AnonimizaDoc

Aplicação web estática para identificar, revisar e substituir dados pessoais em documentos. O processamento é feito no navegador; os arquivos não são enviados a um servidor e não há dependências externas ou etapa de build.

> **Atenção:** a detecção é heurística e pode deixar informações passarem. DOCX e PDF são reconstruídos como documentos de texto simples, sem preservar layout ou conteúdo visual. Revise o resultado antes de compartilhá-lo. A ferramenta não garante anonimização irreversível nem conformidade integral com a LGPD.

## Funcionalidades

- Leitura de TXT em UTF-8, DOCX e PDFs digitais simples, com limite de 20 MB.
- Validação de extensão, tipo MIME e assinatura do arquivo.
- Detecção de CPF e CNPJ com validação dos dígitos, e-mail, telefone, CEP, RG, datas com contexto, endereços, identificadores e termos associados a dados sensíveis.
- Identificação contextual de nomes após rótulos como “Nome”, “Paciente” e “Titular”.
- Revisão individual, inclusão manual de ocorrências, pré-visualização e download no formato correspondente.
- Processamento local, Content Security Policy e botão para limpar os dados mantidos pela página.

## Executar localmente

É necessário um navegador moderno. Para iniciar um servidor estático com Python:

```bash
python -m http.server 8000
```

Acesse `http://localhost:8000`. Também é possível abrir `index.html` diretamente; a aplicação usa scripts clássicos locais para evitar o bloqueio CORS de módulos em `file://`.

## Testes

Abra `tests/index.html` no navegador. A página executa verificações de detecção, criação de DOCX e geração de PDF. Os arquivos de teste usam conteúdo fictício.

## Formatos e limitações

- **TXT:** lê UTF-8 e exporta texto substituído.
- **DOCX:** extrai texto do corpo, cabeçalhos e rodapés e cria um novo DOCX com esses parágrafos. Tabelas, imagens, estilos, layout e metadados não são preservados.
- **PDF:** a extração é heurística e suporta apenas PDFs digitais simples com texto reconhecível. A saída é um PDF novo de texto simples; imagens, layout, metadados e formatação são descartados. Caracteres fora do conjunto básico podem virar `?`.
- PDF digitalizado, protegido por senha ou com codificação/filtros não suportados não pode ser processado. OCR não está implementado.
- Nomes e dados sensíveis são detectados por regras contextuais limitadas. Sempre confira manualmente o documento original e a prévia.

## Privacidade

O conteúdo é processado apenas na memória da página e não é enviado a serviços externos nem gravado em armazenamento persistente pelo aplicativo. Ao limpar a página ou fechá-la, as referências mantidas pela aplicação são descartadas. Isso não substitui a revisão do arquivo exportado nem protege cópias que o usuário salvar fora do aplicativo.

## Estrutura do projeto

```text
index.html
assets/
  css/style.css
  js/app.js
  js/detectionEngine.js
  js/docxProcessor.js
  js/pdfProcessor.js
  js/zip.js
tests/
docs/prompt.md
```

O projeto não declara uma licença de código ainda. Adicione uma licença antes de conceder permissões de reutilização no GitHub.
