# AnonimizaDoc

Aplicação web estática para identificar, revisar e substituir dados pessoais em documentos. O processamento é feito no navegador; os arquivos não são enviados a um servidor e não há dependências externas em tempo de execução nem etapa de build.

> **Atenção:** a detecção é heurística e pode deixar informações passarem. Revise o documento original e o resultado antes de compartilhá-lo. A ferramenta não garante anonimização irreversível nem conformidade integral com a LGPD.

## Funcionalidades

- Leitura de TXT em UTF-8, DOCX e PDFs digitais com texto selecionável, com limite de 20 MB e limites de expansão para reduzir o risco de arquivos compactados maliciosos.
- Validação de extensão, tipo MIME e assinatura do arquivo.
- Detecção de CPF e CNPJ com validação dos dígitos, e-mail, telefone, CEP, RG, datas com contexto, endereços, identificadores, dados bancários e termos associados a dados sensíveis.
- Identificação contextual de nomes após rótulos como “Nome”, “Paciente” e “Titular”, incluindo conectores como “de” e “dos”.
- Revisão individual, filtros por categoria, inclusão manual de ocorrências, pré-visualização e download no formato correspondente.
- Cancelamento do processamento e avisos destacados sobre conteúdo que não pode ser verificado, como imagens, anexos, objetos incorporados e assinaturas.
- DOCX editado no lugar: estilos, tabelas, imagens, cabeçalhos e rodapés são preservados; metadados de autoria são removidos; texto excluído e instruções de campo também são anonimizados; objetos incorporados, altChunk e assinaturas são descartados.
- PDF editado no lugar quando os fluxos de texto são compatíveis, preservando layout e imagens. Se houver anotações, formulários, anexos, scripts ou assinatura, a saída é reconstruída como texto simples para não reter conteúdo fora do texto.
- Processamento local, Content Security Policy estrita (`script-src 'self'`) e botão para limpar os dados mantidos pela página.

## Executar localmente

É necessário um navegador moderno (Chrome/Edge 90+, Firefox 90+ ou Safari 15.4+). Para iniciar o servidor local com cabeçalhos de segurança:

```bash
python serve.py
```

Acesse `http://127.0.0.1:8000`. Para usar outra porta ou interface:

```bash
python serve.py --port 8080
python serve.py --bind 0.0.0.0 --port 8080
```

Também é possível usar `python -m http.server 8000` ou abrir `index.html` diretamente. A aplicação usa scripts clássicos locais para evitar o bloqueio CORS de módulos em `file://`.

## Publicar no GitHub Pages

O projeto é estático e não tem build. Publique a raiz do repositório em **Settings → Pages** usando a branch `main` e a pasta `/ (root)`. O arquivo `.nojekyll` já está incluído para que o Pages não tente processar o site com Jekyll. Não use Git LFS: o GitHub Pages não entrega esses arquivos corretamente. A CSP definida em `serve.py` não é aplicada pelo Pages; a política efetiva é a do `<meta http-equiv="Content-Security-Policy">` em `index.html`.

## Testes

Abra `tests/index.html` no navegador com o servidor local em execução. A página executa verificações de detecção, criação e edição de DOCX, geração e edição de PDF, rejeição de PDF criptografado ou sem texto, remoção de objetos incorporados, limites de expansão e avisos de conteúdo não verificado. Os arquivos de teste usam conteúdo fictício.

## Formatos e limitações

- **TXT:** lê UTF-8 e exporta o texto substituído.
- **DOCX:** edita o texto de `word/document.xml`, cabeçalhos, rodapés, notas e comentários, incluindo `w:delText` (texto excluído em alterações rastreadas) e instruções de campo. A estrutura do pacote é mantida; `docProps/core.xml`, `docProps/app.xml` e propriedades personalizadas são esvaziados, miniaturas são descartadas, relacionamentos de metadados são removidos e atributos de autoria/iniciais/`userId` são esvaziados. Objetos incorporados (`word/embeddings`), conteúdo alternativo (`altChunk`) e assinaturas digitais (`_xmlsignatures`) são removidos. Imagens, `customXml`, gráficos, diagramas e macros são preservados, mas não são verificados; o aviso correspondente é exibido.
- **PDF:** a extração é heurística. A edição no lugar apaga os trechos identificados nos fluxos de texto e preserva layout, imagens e demais objetos; as strings localizáveis do `/Info` e os fluxos XMP de metadados são esvaziados. Anotações, campos de formulário, anexos, scripts embutidos e assinaturas forçam a reconstrução como texto simples, pois não podem ser anonimizados no lugar. Quando há filtros, preditores ou codificações não suportadas, quando um trecho não pode ser mapeado com segurança, quando os metadados não podem ser esvaziados ou quando o conteúdo expandido excede os limites, a saída também é reconstruída. Nessa reconstrução, acentos podem ser removidos e caracteres fora do conjunto básico podem virar `?`.
- Imagens em DOCX e PDF não são lidas: dados pessoais dentro delas não são anonimizados. OCR não está implementado.
- PDF digitalizado, protegido por senha ou sem texto selecionável não pode ser processado.
- Limites: arquivo de entrada de 20 MB; cada entrada DOCX expandida até 64 MB e total de 128 MB; cada fluxo PDF expandido até 64 MB e total de 128 MB.
- Nomes e dados sensíveis são detectados por regras contextuais limitadas. Sempre confira manualmente o documento original e a prévia.

## Privacidade

O conteúdo é processado apenas na memória da página. O aplicativo não usa `localStorage`, `sessionStorage`, IndexedDB, cookies, analytics ou APIs externas, e não registra o texto do documento no console. Ao limpar a página ou fechá-la, as referências mantidas pela aplicação são descartadas. Isso não substitui a revisão do arquivo exportado nem protege cópias que o usuário salvar fora do aplicativo.

## Estrutura do projeto

```text
index.html
favicon.svg
.nojekyll
serve.py
libs/
  fflate.js
  fflate.LICENSE
assets/
  css/style.css
  js/app.js
  js/compat.js
  js/detectionEngine.js
  js/docxProcessor.js
  js/inflate.js
  js/pdfProcessor.js
  js/zip.js
tests/
  index.html
  detectionEngine.test.js
docs/prompt.md
```

## Dependências

- `libs/fflate.js` (MIT) fornece compactação e descompactação local para navegadores sem `CompressionStream`/`DecompressionStream`. A licença está preservada em `libs/fflate.LICENSE`.

O projeto não declara uma licença de código ainda. Adicione uma licença antes de conceder permissões de reutilização no GitHub.
