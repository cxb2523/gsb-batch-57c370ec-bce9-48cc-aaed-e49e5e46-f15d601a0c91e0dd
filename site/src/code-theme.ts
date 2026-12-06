const colour = (name: string) => ({ foreground: `var(--code-${name})` });

export const theme = {
  name: 'site',
  type: 'dark' as const,
  colors: { 'editor.foreground': 'var(--code-ink)', 'editor.background': 'var(--code-bg)' },
  tokenColors: [
    { scope: ['comment', 'punctuation.definition.comment'], settings: colour('dim') },
    { scope: ['string', 'punctuation.definition.string'], settings: colour('str') },
    { scope: ['keyword', 'storage', 'constant.language'], settings: colour('key') },
    { scope: ['keyword.operator', 'storage.type.function.arrow'], settings: colour('ink') },
  ],
};
