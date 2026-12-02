# voz/ — comandos de voz do streamer

O que tem aqui e de onde veio:

| Arquivo | O que é | Origem e licença |
|---|---|---|
| `vosk.js` | reconhecedor de voz Vosk compilado para o navegador (WebAssembly, roda num worker) | [vosk-browser](https://github.com/ccoreilly/vosk-browser) 0.0.8, Apache-2.0 |
| `modelo-pt.part0..2` | modelo pequeno de português `vosk-model-small-pt-0.3` (32 MB), dividido em 3 partes porque a hospedagem aceita no máximo 25 MB por arquivo | [Alpha Cephei](https://alphacephei.com/vosk/models), Apache-2.0 |
| `palavras-pt.js` | as 99 mil palavras que o modelo conhece (para a página de adoção dizer se o nome dá para chamar por voz) | gerado por `ferramentas/gerar-vocabulario-voz.py` a partir do modelo |
| `ouvido.js` | microfone → reconhecedor → comando → mascote | nosso |

Tudo roda no computador do streamer. O áudio não sai da máquina e nada é gravado.
O mascote só baixa estes arquivos quando o streamer liga "ouvir minha voz" no painel.

Para regerar o vocabulário depois de trocar o modelo:

    python3 ferramentas/gerar-vocabulario-voz.py caminho/do/modelo/Gr.fst

Para trocar o modelo: gere o `.tar.gz` (pasta do modelo na raiz do arquivo), divida com
`split -b 12m -d -a 1 modelo.tar.gz modelo-pt.part` e ajuste `PARTES` e `BYTES` em `ouvido.js`.
