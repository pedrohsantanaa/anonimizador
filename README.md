# AnonimizaDoc

Aplicação web estática para identificar, revisar e substituir dados pessoais em documentos. O processamento é feito no navegador; os arquivos não são enviados a um servidor e não há dependências externas em tempo de execução nem etapa de build.

> **Atenção:** a detecção é heurística e pode deixar informações passarem. Revise o documento original e o resultado antes de compartilhá-lo. A ferramenta não garante anonimização irreversível nem conformidade integral com a LGPD.

## Funcionalidades

- Leitura de TXT em UTF-8, DOCX e PDFs digitais com texto selecionável, com limite de 20 MB.
- Validação de extensão, tipo MIME e assinatura do arquivo.
- Detecção de CPF e CNPJ com validação dos dígitos, e-mail, telefone, CEP, RG, datas com contexto, endereços, identificadores, dados bancários e termos associados a dados sensíveis.
- Identificação contextual de nomes após rótulos como “Nome”, “Paciente” e “Titular”.
- Revisão individual, filtros por categoria, inclusão manual de ocorrências, pré-visualização e download no formato correspondente.
- DOCX editado no lugar: estilos, tabelas, imagens, cabeçalhos e rodapés são preservados; metadados de autoria são removidos.
- PDF editado no lugar quando os fluxos de texto são compatíveis, preservando layout e imagens. Caso contrário, a saída é reconstruída como texto simples e o aviso é exibido.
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

## Testes

Abra `tests/index.html` no navegador com o servidor local em execução. A página executa verificações de detecção, criação e edição de DOCX, geração de PDF e edição de PDF no lugar. Os arquivos de teste usam conteúdo fictício.

## Formatos e limitações

- **TXT:** lê UTF-8 e exporta o texto substituído.
- **DOCX:** edita o texto de `word/document.xml`, cabeçalhos, rodapés, notas e comentários. A estrutura do pacote é mantida; `docProps/core.xml`, `docProps/app.xml` e propriedades personalizadas são esvaziados, miniaturas são descartadas, os relacionamentos de metadados são removidos e os atributos de autoria/iniciais de comentários e revisões são esvaziados. Outros elementos não textuais ainda podem conter informações que não são detectadas.
- **PDF:** a extração é heurística. A edição no lugar apaga os trechos identificados nos fluxos de texto e preserva layout, imagens e demais objetos; as strings localizáveis do `/Info` e os fluxos XMP de metadados são esvaziados. Quando há filtros, preditores ou codificações não suportadas, quando um trecho não pode ser mapeado com segurança ou quando os metadados não podem ser esvaziados, a saída é reconstruída como texto simples, com perda de layout, imagens e metadados. Nessa reconstrução, acentos podem ser removidos e caracteres fora do conjunto básico podem virar `?`.
- PDF digitalizado, protegido por senha ou com texto não reconhecido não pode ser processado. OCR não está implementado.
- Nomes e dados sensíveis são detectados por regras contextuais limitadas. Sempre confira manualmente o documento original e a prévia.

## Privacidade

O conteúdo é processado apenas na memória da página. O aplicativo não usa `localStorage`, `sessionStorage`, IndexedDB, cookies, analytics ou APIs externas, e não registra o texto do documento no console. Ao limpar a página ou fechá-la, as referências mantidas pela aplicação são descartadas. Isso não substitui a revisão do arquivo exportado nem protege cópias que o usuário salvar fora do aplicativo.

## Estrutura do projeto

```text
index.html
favicon.svg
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
