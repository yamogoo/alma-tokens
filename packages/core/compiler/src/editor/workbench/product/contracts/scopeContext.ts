import {domainIds,themeRegistry,type ThemeRegistry,type Assignments,type ThemeContext} from '../../../themeScopes';
import type {ScopeData} from '../../../scopeColors';
import type {Instance,Node,Catalog} from './model';

export interface ScopeInput {
  registry: ThemeRegistry;
  assignments: Assignments;
  styles: ScopeData['styles'];
}

export function scopeInput(data:ScopeData | undefined,itemId:string):ScopeInput | undefined {
  if(!data)return;
  return {
    registry:themeRegistry(data.builtins,data.scopes,new Set(Object.keys(data.palette))),
    assignments:data.scopes.instances[itemId]??{},
    styles:data.styles,
  };
}

export function nodeContext(input:ScopeInput,parent:ThemeContext,catalog:Catalog,path:string,component:string) {
  const row=input.assignments[path];
  if(!row)return parent;
  if(!catalog[component]?.passesThemes)throw Error('Only Container passes theme scopes · '+path);
  return input.registry.resolve(parent,path,row);
}

// Supplied slot content can move across a boundary inside a nested definition.
export function rebaseSlot(nodes:Node[],input:ScopeInput,parent:ThemeContext,catalog:Catalog) {
  for(const node of nodes) {
    const themes=nodeContext(input,parent,catalog,node.path,node.component);
    node.envVars={themes};
    for(const children of Object.values(node.slots))rebaseSlot(children,input,themes,catalog);
  }
}

export function walkScopes(nodes:Node[],registry:ThemeRegistry,assignments:Assignments,start=registry.root) {
 const contexts=new Map<string,ThemeContext>();
 function visit(node:Node,parent:ThemeContext) {
  const row=assignments[node.path];
  const themes=registry.resolve(parent,node.path,row);
  contexts.set(node.path,themes);
  for(const children of Object.values(node.slots))for(const child of children)visit(child,themes);
 }
 for(const node of nodes)visit(node,start);
 return contexts;
}

// Publish complete domains only on their own boundaries. Re-evaluate dependent
// expressions there even when the parent happens to resolve to the same ID.
export function scopeAttrs(tree:Instance,context?:ThemeContext,parent?:ThemeContext) {
 if(!context||!tree.scopeStyles)return {};
 const style:Record<string,string>={};
 for(const domain of domainIds) {
  const theme=context[domain];
  if(parent?.[domain].id!==theme.id || parent?.[domain].source!==theme.source)
    Object.assign(style,tree.scopeStyles[theme.id]);
 }
 return {'data-alma-scope':Object.keys(style).length?'':undefined,'data-alma-syntax':context.syntax.id,'data-alma-ui':context.ui.id,style};
}
