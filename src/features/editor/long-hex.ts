/** The build's minifier may shorten #ffffff to #fff; Monaco only takes the long form, and throws on the short one. */
export const longHex = (v: string) => v.trim().replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3')
