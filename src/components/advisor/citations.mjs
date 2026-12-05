// Normalize grouped numeric references so the report and its source panel agree.
export function expandCitations(value) {
  return String(value).replace(/[\[【](\d+(?:\s*[,，、]\s*\d+)*)[\]】]/g,
    (_, numbers) => numbers.match(/\d+/g).map(n => '[' + n + ']').join(''));
}
