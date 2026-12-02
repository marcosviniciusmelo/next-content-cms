import sanitize from 'sanitize-html';
export function sanitizeHtml(html:string):string {
 return sanitize(html,{allowedTags:['p','div','span','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','s','del','blockquote','pre','code','ul','ol','li','br','hr','a'],allowedAttributes:{a:['href','title','target','rel'],p:['style'],div:['style'],span:['style']},allowedSchemes:['http','https','mailto'],allowProtocolRelative:false,allowedStyles:{'*':{'text-align':[/^(left|center|right|justify)$/],'color':[/^#[0-9a-f]{3,6}$/i],'font-weight':[/^(bold|normal|[4-7]00)$/],'font-style':[/^(italic|normal)$/]}}});
}
