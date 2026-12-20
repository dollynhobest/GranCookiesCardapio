# Gran Cookies — cardápio digital

Cardápio do dia com carrinho e envio do pedido pelo WhatsApp. É um site estático (HTML, CSS e JavaScript puros): não precisa de servidor, de instalação nem de internet para as fontes e ícones. Funciona direto no GitHub Pages.

## O que mudou nesta versão

- Visual novo, criado a partir do logo: cores de forno, chocolate e massa, tipografia arredondada e capa com chocolate derretido.
- Fotos otimizadas: de cerca de 17 MB para menos de 1 MB. O site abre muito mais rápido no celular.
- Ao tocar no produto, abre uma janela com foto grande, descrição completa, quantidade e personalização.
- Categorias fixas no topo, que acompanham a rolagem.
- Barra do pedido sempre à mão, aviso ao adicionar e progresso da entrega grátis ("faltam 2 cookies").
- Formulário com avisos junto ao campo (sem pop-ups), máscara de telefone e dados do cliente lembrados.
- Se a página recarregar (por exemplo, ao voltar do WhatsApp), o pedido em andamento é recuperado. Ele fica guardado por 6 horas.
- No celular, o botão "voltar" fecha a janela aberta em vez de sair do site.
- A mensagem enviada ao WhatsApp continua no mesmo formato de antes.

Correções pequenas: "Adicionais" opcionais agora podem ser desmarcados, "Última unidade" substitui "Últimas 1 unidade", a foto do Oreo foi ligada ao produto, e os sabores do Bubble Drink "Maracujá" e "Melancia", que estavam com acento errado, foram corrigidos.

## Arquivos

| Arquivo ou pasta | Para que serve |
| --- | --- |
| `cardapio.js` | **O único arquivo que você precisa editar no dia a dia**: produtos, preços, estoque, WhatsApp, promoção. |
| `index.html` | Estrutura da página e textos da capa. |
| `style.css` | Aparência. As cores da marca estão no começo, em `:root`. |
| `script.js` | Funcionamento (carrinho, pedido, janelas). Normalmente não precisa mexer. |
| `imagens/` | Fotos dos produtos e do logo. |
| `fonts/` | Fontes do site (já inclusas, não dependem do Google). |
| `audio/` | Música de fundo, opcional. |

## Como publicar no GitHub Pages

1. Descompacte o zip.
2. No repositório do GitHub, use **Add file → Upload files** e envie **todos os arquivos e pastas** para a raiz, substituindo os antigos.
3. Opcional: apague do repositório os arquivos antigos que não são mais usados (as fotos `.png` e o `gran-cookies-logo.webp`).
4. Se o seu repositório já tem uma música em `audio/`, **não apague**: o zip traz a pasta só com um aviso.
5. Em **Settings → Pages**, deixe a publicação pela branch principal, na pasta raiz.
6. Aguarde cerca de 1 minuto e abra o endereço do site. Se ainda aparecer a versão antiga, atualize a página sem usar o cache.

Para ver no computador antes de publicar, basta abrir o `index.html` no navegador.

## Editar o cardápio (cardapio.js)

O formato é o mesmo de antes: um `cardapio.js` antigo continua funcionando nesta versão.

**Produto**

```js
{
  id: "kinder-bueno",                 // único, sem espaços nem acentos
  categoria: "cookies",               // id de uma categoria
  nome: "Kinder Bueno",
  descricao: "Massa com chocolate ao leite e recheio de creme de avelã.",
  preco: 16.50,
  estoque: 6,                         // quantidade do dia; 0 mostra "Esgotado"
  imagem: "imagens/kinder-bueno.webp",
  tag: "Novo",                        // opcional: selo no card ("Novo", "Promoção"...)
  disponivel: true                    // false esconde o produto
}
```

- Para tirar um sabor do cardápio, troque `disponivel: true` por `false`.
- Para atualizar o estoque do dia, altere o número em `estoque`.
- Escrever `(Novo)` antes do nome, ou `(Promoção)` depois, também vira selo automaticamente.
- O texto "Últimas N unidades" aparece quando restam 3 ou menos.

**Opções de personalização** (como no Bubble Drink): use `gruposAdicionais`, com `tipo` `"unica"` (uma opção) ou `"multipla"` (várias), `obrigatorio`, `minimo`, `maximo` e `opcoes` com `preco` (use valor positivo para acréscimo).

**Entrega**

- `CONFIGURACAO_PEDIDO.taxaEntrega`: valor da entrega, em reais. Antes ficava dentro do `script.js`.
- `CONFIGURACAO_PEDIDO.tempoPreparoMinutos`: tempo de preparo mostrado na capa.
- `PROMOCAO_ENTREGA`: liga e desliga a entrega grátis, e define o mínimo de cookies e o raio em km. A promoção conta só os produtos da categoria `cookies`.
- Entrega em escola e retirada não pagam taxa.

**WhatsApp**: o número fica em `WHATSAPP_GRAN_COOKIES`, no formato `55` + DDD + número, sem espaços.

**Música**: configure em `CONFIGURACAO_MUSICA` e coloque o arquivo em `audio/`. Os navegadores só liberam o som depois do primeiro toque na tela. Hoje o arquivo `audio/minha-musica.mp3` não está no zip.

## Fotos

Use fotos quadradas, de cerca de 900 × 900 px, em WebP ou JPG e com menos de 150 KB. O site `squoosh.app` converte e reduz de graça. Mais detalhes em `imagens/LEIA-ME.txt`.

## Prévia do link no WhatsApp e no Instagram

Para a imagem aparecer quando o link do site for compartilhado, abra o `index.html` e troque o endereço de `og:image` pelo endereço completo, por exemplo `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/imagens/og-image.jpg`.
