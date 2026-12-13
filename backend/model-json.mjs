// Models write math as LaTeX inside JSON strings without doubling the backslash, e.g.
// "ko":"\(x^2+3x+5\)" or "\(2\times5\)". JSON has no \( escape, so the whole reply used to be
// rejected. An escape JSON does not define is read as a literal backslash. With subtitleText,
// a control escape directly followed by a letter (\times, \frac, \nabla, \beta) is literal too:
// subtitle lines never hold tabs, form feeds or newlines, while code fields legitimately do.
const JSON_ESCAPE=/\\(["\\/bfnrt]|u[0-9a-fA-F]{4})?/g;
const SUBTITLE_ESCAPE=/\\(["\\/]|[bfnrt](?![A-Za-z])|u[0-9a-fA-F]{4})?/g;

/** Parses a model's JSON reply (optionally fenced); throws SyntaxError when it is still not JSON. */
export function parseModelJSON(text,{subtitleText=false}={}){
  const body=text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
  return JSON.parse(body.replace(subtitleText?SUBTITLE_ESCAPE:JSON_ESCAPE,(escape,known)=>known?escape:'\\\\'));
}
