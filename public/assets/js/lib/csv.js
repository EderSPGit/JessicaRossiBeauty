// A small, strict CSV reader (RFC 4180): quoted fields, commas and line breaks inside quotes, "" for a quote, a byte-order mark
// at the start, CRLF or LF line ends. Fresha's exports are plain CSV, so this is all that is needed; there is no library to load.

/**
 * @param {string} text
 * @returns {string[][]} the rows, each a list of fields; completely empty lines are dropped
 */
export function parseCsv(text) {
  const source = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  const endField = () => { row.push(field); field = ""; };
  const endRow = () => {
    endField();
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; } // "" is a quote inside quotes
        else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") endField();
    else if (ch === "\n") endRow();
    else if (ch === "\r") { if (source[i + 1] === "\n") i++; endRow(); }
    else field += ch;
  }
  if (field !== "" || row.length) endRow(); // last line without a final line break
  return rows;
}
