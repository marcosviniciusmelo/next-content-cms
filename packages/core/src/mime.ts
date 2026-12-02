export function validMimePattern(value:unknown):value is string{return typeof value==='string'&&value.length<=100&&/^[a-z][a-z0-9!#$&^_.+-]*\/(?:[a-z0-9!#$&^_.+-]+|\*)$/i.test(value);}
/** Matches server-detected MIME types; a field allowlist never expands storage formats. */
export function matchesMimeType(mime:string,patterns?:readonly string[]):boolean{const normalized=mime.toLowerCase();return !patterns||patterns.some(pattern=>{const value=pattern.toLowerCase();return value.endsWith('/*')?normalized.startsWith(value.slice(0,-1)):value===normalized;});}
