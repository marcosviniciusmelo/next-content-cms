import {createElement,type ReactNode,type CSSProperties} from 'react';
import {elements,readTabItems,resolveStyle,type Breakpoint,type BuilderDocument,type BuilderNode,type BuilderStyle,type ElementType} from './document.js';
import {sanitizeHtml} from './sanitize.js';
import {Image as ImageIcon,Video as VideoIcon,ChevronDown} from 'lucide-react';
import {VisualTabs} from './widgets.js';
type EditText=(field:string,content:ReactNode,multiline?:boolean,tabIndex?:number)=>ReactNode;
function linkStyle(mode:string|undefined):CSSProperties{return mode==='link'?{color:'inherit',textDecoration:'underline'}:{display:'inline-flex',alignItems:'center',gap:8,padding:'10px 18px',borderRadius:4,background:mode==='white'?'#fff':mode==='red'?'var(--builder-accent,#222)':'#222',color:mode==='white'?'#222':'#fff'};}
function renderContent(node:BuilderNode,children:ReactNode,edit?:EditText):ReactNode{
 const p=node.props;
 const text=(key:string,multiline=false)=>edit?.(key,p[key]??'',multiline)??p[key];
 switch(node.type){
 case 'section':case 'container':case 'flex':case 'grid':case 'card':return children;
 case 'heading':return createElement('h'+p.level,{className:'builder-heading'},text('text'));
 case 'text':return <div className="builder-text">{text('text',true)}</div>;
 case 'image':return p.src?<img className="builder-media" src={p.src} alt={p.alt??''} loading="lazy"/>:<div className="builder-media builder-media-placeholder"><span><ImageIcon size={24}/><span>Image placeholder</span></span></div>;
 case 'video':return p.src?<video className="builder-media" src={p.src} aria-label={p.title} controls preload="metadata"/>:<div className="builder-media builder-media-placeholder"><span><VideoIcon size={24}/><span>Video placeholder</span></span></div>;
 case 'button':return <a className={`builder-button builder-button-${p.mode??'default'}`} href={p.href||undefined}>{text('text')}</a>;
 case 'divider':return <hr className="builder-divider"/>;
 case 'spacer':return null;
 case 'richText':return <div className="builder-rich-text" data-builder-rich-text dangerouslySetInnerHTML={{__html:sanitizeHtml(p.html??'')}}/>;
 case 'quote':return <figure className="builder-quote"><blockquote>{text('text')}</blockquote><figcaption>{text('attribution')}</figcaption></figure>;
 case 'callout':return <aside className="builder-callout"><h3>{text('title')}</h3><div className="builder-text">{text('text',true)}</div></aside>;
 case 'accordion':return <details className="builder-accordion" open={edit?true:undefined}><summary>{text('title')}<ChevronDown size={18} aria-hidden="true"/></summary><div className="builder-accordion-content">{text('text',true)}</div></details>;
 case 'heroSection':return <header className="builder-hero" style={{padding:p.size==='large'?'80px 32px':'40px 24px',backgroundColor:p.bgColor||(p.mode==='dark'?'#222':'#eee'),color:p.mode==='dark'?'#fff':'#222',...(p.backgroundImage?{backgroundImage:'url('+JSON.stringify(p.backgroundImage)+')',backgroundSize:'cover'}:{})}}>{p.breadcrumb&&<small>{text('breadcrumb')}</small>}{p.icon&&<img src={p.icon} alt="" width={48}/>}<h1>{text('heading')}</h1><div style={{whiteSpace:'pre-wrap'}}>{text('subheading',true)}</div>{p.ctaLabel&&<a href={p.ctaUrl||undefined} style={linkStyle(p.ctaStyle)}>{text('ctaLabel')}</a>}</header>;
 case 'infoCard':return <article className="builder-info-card" style={{display:p.style==='horizontal'?'flex':'block',gap:20,padding:24,border:'1px solid #ddd',borderRadius:8}}>{p.image&&<img src={p.image} alt="" style={{maxWidth:'100%',width:p.style==='horizontal'?'40%':'100%'}}/>}<div>{p.title&&<h3>{text('title')}</h3>}<div style={{whiteSpace:'pre-wrap'}}>{text('description',true)}</div><a style={linkStyle(p.linkStyle)} href={p.linkUrl||undefined} target={p.openNewTab==='true'?'_blank':undefined} rel="noopener noreferrer">{p.linkIcon&&<img src={p.linkIcon} alt="" width={16}/>} {text('linkLabel')}</a></div></article>;
 case 'tabs':{const items=readTabItems(p.items??'');return items.success?<VisualTabs items={items.data} layout={p.layout} size={p.size} {...(edit?{edit}:{})}/>:null;}
 }
}
const shadows = { none: 'none', small: '0 2px 8px #0002', large: '0 8px 24px #0003' };
const componentCss=`[data-builder-scope] .builder-media-placeholder>span{display:flex;flex-direction:column;align-items:center;gap:10px}[data-builder-scope] .builder-tablist{border-bottom:1px solid #ddd;padding:4px;background:#f7f7f7;border-radius:8px;flex-wrap:wrap}[data-builder-scope] .builder-tab{background:transparent;border:0;border-radius:6px;font-family:inherit;font-size:13px;font-weight:600;color:#666;cursor:pointer}[data-builder-scope] .builder-tab[aria-selected=true]{background:#fff;color:#171717;box-shadow:0 1px 4px #0002}[data-builder-scope] .builder-tabpanel{line-height:1.7;color:#53535d}[data-builder-scope] .builder-hero h1{margin:12px 0 18px;font-size:clamp(28px,4vw,56px);line-height:1.08;letter-spacing:-.04em}[data-builder-scope] .builder-hero a{margin-top:24px}[data-builder-scope] .builder-info-card h3{margin:0 0 12px;font-size:24px;line-height:1.2}[data-builder-scope] .builder-info-card img{object-fit:cover;border-radius:6px}[data-builder-scope] .builder-info-card a{margin-top:16px}[data-builder-scope]{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--builder-ink);line-height:1.55}[data-builder-scope] .builder-node{box-sizing:border-box;min-width:0}[data-builder-scope] .builder-heading{font-size:inherit;font-weight:inherit;font-style:inherit;margin:0;color:inherit;line-height:1.12;letter-spacing:-.03em}[data-builder-scope] .builder-text{white-space:pre-wrap;color:inherit}[data-builder-scope] .builder-media{display:block;width:100%;max-width:100%;height:auto;border-radius:10px;object-fit:cover;background:#eef1f5}[data-builder-scope] .builder-media-placeholder{display:grid;min-height:180px;aspect-ratio:16/9;place-items:center;color:#778195;font-size:13px;border:1px dashed #cdd4df}[data-builder-scope] .builder-button{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:10px 18px;border-radius:8px;background:var(--builder-accent);color:#fff;text-decoration:none;font-size:14px;font-weight:650;line-height:1;transition:filter .15s ease,transform .15s ease}[data-builder-scope] .builder-button:hover{filter:brightness(.92);transform:translateY(-1px)}[data-builder-scope] .builder-button-white{background:#fff;color:var(--builder-ink);box-shadow:0 1px 3px #0002}[data-builder-scope] .builder-button-link{min-height:0;padding:0;background:transparent;color:var(--builder-accent);text-decoration:underline;text-underline-offset:3px}[data-builder-scope] .builder-divider{width:100%;margin:0;border:0;border-top:1px solid color-mix(in srgb,var(--builder-ink) 18%,transparent)}[data-builder-scope] .builder-rich-text ul{list-style:disc;padding-left:1.5em}[data-builder-scope] .builder-rich-text ol{list-style:decimal;padding-left:1.5em}[data-builder-scope] .builder-rich-text p{margin:.75em 0}[data-builder-scope] .builder-rich-text>:first-child{margin-top:0}[data-builder-scope] .builder-rich-text>:last-child{margin-bottom:0}[data-builder-scope] .builder-rich-text :is(h1,h2,h3,h4){line-height:1.2;letter-spacing:-.02em}[data-builder-scope] .builder-rich-text a{color:var(--builder-accent);text-underline-offset:3px}[data-builder-scope] .builder-quote{margin:0;padding:20px 24px;border-left:3px solid var(--builder-accent);background:color-mix(in srgb,var(--builder-accent) 6%,white);border-radius:0 10px 10px 0}[data-builder-scope] .builder-quote blockquote{margin:0;font-size:1.1em;font-weight:500;line-height:1.5}[data-builder-scope] .builder-quote figcaption{margin-top:10px;color:#697386;font-size:.875em}[data-builder-scope] .builder-callout{padding:20px 22px;border:1px solid #dce3ec;border-radius:10px;background:#f7f9fc}[data-builder-scope] .builder-callout h3{margin:0 0 6px;font-size:1rem}[data-builder-scope] .builder-accordion{border:1px solid #dce3ec;border-radius:10px;background:#fff;overflow:hidden}[data-builder-scope] .builder-accordion summary{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 18px;cursor:pointer;font-weight:650;list-style:none}[data-builder-scope] .builder-accordion summary::-webkit-details-marker{display:none}[data-builder-scope] .builder-accordion summary>svg{flex-shrink:0;transition:transform .15s}[data-builder-scope] .builder-accordion[open] summary>svg{transform:rotate(180deg)}[data-builder-scope] .builder-accordion-content{padding:0 18px 18px;white-space:pre-wrap;color:#536072}`;

function declarations({ columns, rows, shadow, borderWidth, backgroundImage, blockAlignment, ...style }: BuilderStyle) {
  const properties = {
    ...style,
    marginInlineStart: blockAlignment ? blockAlignment === 'start' ? '0' : 'auto' : undefined,
    marginInlineEnd: blockAlignment ? blockAlignment === 'end' ? '0' : 'auto' : undefined,
    gridTemplateColumns: columns ? `repeat(${columns}, minmax(0, 1fr))` : undefined,
    gridTemplateRows: rows ? `repeat(${rows}, auto)` : undefined,
    boxShadow: shadow ? shadows[shadow] : undefined,
    borderWidth,
    borderStyle: borderWidth ? 'solid' : undefined,
    backgroundImage: backgroundImage ? `url("${backgroundImage}")` : undefined,
    backgroundSize: backgroundImage ? 'cover' : undefined,
    backgroundPosition: backgroundImage ? 'center' : undefined,
  };
  return Object.entries(properties).flatMap(([key, value]) =>
    value === undefined ? [] : [`${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${value};`],
  ).join('');
}

export function renderElement(node: BuilderNode, children: ReactNode, edit?: EditText) {
  return renderContent(node, children, edit);
}

export function nodeTag(type: ElementType) {
  if (type === 'section') return 'section';
  if (type === 'card') return 'article';
  return 'div';
}

export function documentCss(document: BuilderDocument, scope: string, preview?: Breakpoint) {
  const groups = { base: '', tablet: '', mobile: '' };
  function visit(node: BuilderNode) {
    for (const breakpoint of preview ? [preview] : ['base', 'tablet', 'mobile'] as const) {
      const container = node.type === 'heroSection' ? 'container-type:inline-size;min-width:0;' : '';
      groups[breakpoint] += `[data-builder-scope="${scope}"] [data-builder-node="${node.id}"]{${container}${declarations(resolveStyle(node, breakpoint))}}`;
    }
    node.children.forEach(visit);
  }
  visit(document.root);
  return `[data-builder-scope="${scope}"]{--builder-accent:#4f46e5;--builder-surface:#f5f5f5;--builder-ink:#202124;}${componentCss}` +
    (preview ? groups[preview] : groups.base + `@media(max-width:1023px){${groups.tablet}}@media(max-width:639px){${groups.mobile}}`);
}

export function DocumentRenderer({ document, slug = '' }: { document: BuilderDocument; slug?: string }) {
  function render(node: BuilderNode): ReactNode {
    const Tag = nodeTag(node.type);
    return <Tag key={node.id} className={`builder-node builder-node-${node.type}`} data-builder-node={node.id}>{renderElement(node, node.children.map(render))}</Tag>;
  }
  return <div data-builder-scope="public" style={{ containerType: 'inline-size' }}><style>{documentCss(document, 'public')}</style>{render(document.root)}</div>;
}
