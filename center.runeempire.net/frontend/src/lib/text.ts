/** A text's length as Laravel's `max:` counts it (mb_strlen): characters, not UTF-16 units (an emoji is one). */
export const characters = (text: string) => Array.from(text).length
