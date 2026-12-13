const boundWords =
  /(?<![\p{L}\p{N}_])(a|i|v|s|z|k|o|u|na|do|od|ve|se|ze|ke|bez|pro|za|po|ale|nebo|ani|či|že|aby|jako|když|pokud|protože|přestože|ačkoli|než|takže|zda|jestli|kdyby|dokud|aniž|neboť)\s+(?=\S)/giu;

// Form values, code and option labels (which double as values) keep their exact text.
const untouched = 'input, textarea, select, datalist, code, pre, script, style';

function formatTextNode(node: Node) {
  if (node.parentElement?.closest(untouched)) return;
  const value = node.nodeValue ?? '';
  const formatted = value.replace(boundWords, '$1 ');
  if (formatted !== value) node.nodeValue = formatted;
}

/** Keep Czech prepositions and conjunctions with the following word. */
function formatCzechTypography(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return formatTextNode(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) formatTextNode(walker.currentNode);
}

const untouchedTag = /^<(\/?)(textarea|select|datalist|code|pre|script|style)\b/i;

/** The same rule for server-rendered HTML, read before any script runs. */
export function formatCzechTypographyHtml(html: string) {
  let untouchedDepth = 0;
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      const tag = untouchedTag.exec(part);
      if (tag) untouchedDepth += tag[1] ? -1 : 1;
      if (part.startsWith('<') || untouchedDepth > 0) return part;
      return part.replace(boundWords, '$1\u00a0');
    })
    .join('');
}

/** Format the current text and everything rendered later. Returns the cleanup. */
export function keepCzechTypography(root: HTMLElement) {
  formatCzechTypography(root);
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') formatTextNode(mutation.target);
      else mutation.addedNodes.forEach(formatCzechTypography);
    }
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
