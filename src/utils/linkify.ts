export type LinkifiedSegment =
  | { type: 'text'; text: string }
  | { type: 'link'; text: string; href: string };

const URL_PATTERN =
  /\b(?:https?:\/\/[^\s<>"']+|www\.(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"']*)?)/gi;

function splitTrailingPunctuation(candidate: string): {
  linkText: string;
  trailingText: string;
} {
  let linkText = candidate;
  let trailingText = '';

  while (linkText.length > 0) {
    const lastCharacter = linkText[linkText.length - 1];

    if ('.,;:!?'.includes(lastCharacter)) {
      trailingText = lastCharacter + trailingText;
      linkText = linkText.slice(0, -1);
      continue;
    }

    const openingCharacter =
      lastCharacter === ')' ? '(' : lastCharacter === ']' ? '[' : lastCharacter === '}' ? '{' : null;

    if (openingCharacter) {
      const openingCount = linkText.split(openingCharacter).length - 1;
      const closingCount = linkText.split(lastCharacter).length - 1;
      if (closingCount > openingCount) {
        trailingText = lastCharacter + trailingText;
        linkText = linkText.slice(0, -1);
        continue;
      }
    }

    break;
  }

  return { linkText, trailingText };
}

/**
 * Divide un texto en fragmentos normales y enlaces pulsables sin alterar
 * el contenido: al unir `segment.text` se obtiene exactamente el original.
 * Detecta URL http/https y dominios que empiezan por www.
 */
export function linkifyText(text: string): LinkifiedSegment[] {
  if (!text) {
    return [];
  }

  const segments: LinkifiedSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(URL_PATTERN)) {
    const matchIndex = match.index ?? 0;
    const { linkText, trailingText } = splitTrailingPunctuation(match[0]);

    if (!linkText) {
      continue;
    }

    if (matchIndex > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, matchIndex) });
    }

    segments.push({
      type: 'link',
      text: linkText,
      href: /^www\./i.test(linkText) ? `https://${linkText}` : linkText,
    });

    if (trailingText) {
      segments.push({ type: 'text', text: trailingText });
    }

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text }];
}
