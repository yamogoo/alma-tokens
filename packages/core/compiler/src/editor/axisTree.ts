/** Trees keep canonical paths; filtering is a view operation only. */
export interface AxisNode<T = unknown> { id:string; label:string; children:AxisNode<T>[]; token?:T }
export function buildAxisTree<T>(tokens:readonly T[],path:(token:T)=>string,label:(key:string)=>string=key=>key):AxisNode<T>[] {
 const roots:AxisNode<T>[]=[];
 for(const token of tokens){const parts=path(token).split('/');let children=roots;
  parts.forEach((key,index)=>{const id=parts.slice(0,index+1).join('/');let node=children.find(node=>node.id===id);if(!node){node={id,label:label(key),children:[]};children.push(node)}if(index===parts.length-1)node.token=token;children=node.children});
 }
 return roots;
}
interface SearchNode {id:string;label:string;children:SearchNode[]}
export function filterAxisTree<T extends SearchNode>(nodes:readonly T[],query:string):T[]{
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 if(!terms.length)return [...nodes];
 const visit=<N extends SearchNode>(node:N):N|undefined=>{
  if(terms.every(term=>`${node.id} ${node.label}`.toLowerCase().includes(term)))return node;
  const children=node.children.map(child=>visit(child)).filter((child):child is SearchNode=>Boolean(child));
  return children.length?{...node,children}:undefined;
 };
 return nodes.map(node=>visit(node)).filter((node):node is T=>Boolean(node));
}

export interface ReferenceLeaf {
 path:string; type:string; role:string; writable?:boolean; namespace?:string; sourceNamespaces?:readonly string[]; references:Record<string,string>; explicit?:string[];
}

export interface ReferenceChange {target:string;source:string;references:Record<string,string>;current:Record<string,string>}
export interface RelinkPlan {changes:ReferenceChange[];unmatched:string[];preserved:string[];unchanged:string[];error?:string}
export const descendants=(path:string,root:string)=>path.startsWith(root+'/');
export function branchPaths(leaves:readonly ReferenceLeaf[]):string[]{const paths=new Set<string>();for(const leaf of leaves){const parts=leaf.path.split('/');for(let i=1;i<parts.length;i++)paths.add(parts.slice(0,i).join('/'))}return [...paths]}

/** Reuse descendant lists when comparing a target against many source branches. */
export function indexReferenceBranches(leaves:readonly ReferenceLeaf[]):Map<string,ReferenceLeaf[]> {
 const index=new Map<string,ReferenceLeaf[]>();
 for(const leaf of leaves){const parts=leaf.path.split('/');for(let i=1;i<parts.length;i++){const path=parts.slice(0,i).join('/');let children=index.get(path);if(!children){children=[];index.set(path,children)}children.push(leaf)}}
 return index;
}

/** Exact relative semantic keys (or explicit prefix mappings), never array positions. */
export function previewAxisReference(leaves:readonly ReferenceLeaf[],targetPath:string,sourcePath:string,replaceOverrides=false,keyMap:Record<string,string>={},checkCycles=true,index?:ReadonlyMap<string,readonly ReferenceLeaf[]>):RelinkPlan {
 const plan:RelinkPlan={changes:[],unmatched:[],preserved:[],unchanged:[]};
 if(targetPath===sourcePath||descendants(sourcePath,targetPath)||descendants(targetPath,sourcePath))return {...plan,error:'Source and target branches must be independent.'};
 const sourceLeaves=index?(index.get(sourcePath)??[]):leaves.filter(leaf=>descendants(leaf.path,sourcePath));
 const byPath=new Map(sourceLeaves.map(leaf=>[leaf.path,leaf])),mappingKeys=Object.keys(keyMap).sort((a,b)=>b.length-a.length);
 for(const target of index?(index.get(targetPath)??[]):leaves.filter(leaf=>descendants(leaf.path,targetPath))){
  if(target.writable===false){plan.unmatched.push(target.path);continue}
  const relative=target.path.slice(targetPath.length+1),mapping=mappingKeys.find(key=>relative===key||relative.startsWith(key+'/'));
  const suffix=mapping?keyMap[mapping]+relative.slice(mapping.length):relative;
  let source=byPath.get(sourcePath+'/'+suffix);
  // Slot anatomy can differ from its semantic source tree. Existing aliases declare
  // that relationship; retain their descendant semantic keys under the new root.
  if(!source&&!mapping){
   const linked=Object.entries(target.references).filter(([mode,ref])=>ref&&!target.explicit?.includes(mode));
   const candidates=new Set<ReferenceLeaf>();
   // Look up possible semantic tails directly instead of scanning every source
   // descendant for each unmatched target (quadratic on large branches).
   for(const path of [target.path,...linked.slice(0,1).map(([,ref])=>ref)]){
    const parts=path.split('/');
    for(let i=0;i<parts.length-1;i++){
     const suffix=parts.slice(i).join('/'),leaf=byPath.get(sourcePath+'/'+suffix);
     if(!leaf||leaf.type!==target.type||leaf.role!==target.role)continue;
     const tail='/'+suffix;
     if(target.path.endsWith(tail)||(linked.length>0&&linked.every(([,ref])=>ref.endsWith(tail))))candidates.add(leaf);
    }
   }
   if(candidates.size===1)source=[...candidates][0];
  }

  if(!source||(source.namespace&&target.sourceNamespaces&&!target.sourceNamespaces.includes(source.namespace))||source.type!==target.type||source.role!==target.role||Object.keys(target.references).some(mode=>!(mode in source.references))){plan.unmatched.push(target.path);continue}
  const references:Record<string,string>={};
  for(const mode of Object.keys(target.references))if(replaceOverrides||!target.explicit?.includes(mode))references[mode]=source.path;
  if(Object.keys(references).length<Object.keys(target.references).length)plan.preserved.push(target.path);
  if(Object.keys(references).length&&Object.entries(references).some(([mode,ref])=>target.references[mode]!==ref))plan.changes.push({target:target.path,source:source.path,references,current:target.references});else plan.unchanged.push(target.path);
 }
 if(!checkCycles||!plan.changes.length)return plan;
 // Check the proposed reference graph, including links authored in earlier operations.
 const refs=new Map(leaves.map(leaf=>[leaf.path,{...leaf.references}]));for(const change of plan.changes)Object.assign(refs.get(change.target)!,change.references);
 const modes=new Set(leaves.flatMap(leaf=>Object.keys(leaf.references)));
 for(const mode of modes){const done=new Set<string>(),active=new Set<string>();const visit=(path:string):boolean=>{if(active.has(path))return true;if(done.has(path))return false;active.add(path);const ref=refs.get(path)?.[mode]??(mode.startsWith("density:")?refs.get(path)?.reference:undefined);if(ref&&refs.has(ref)&&visit(ref))return true;active.delete(path);done.add(path);return false};if(plan.changes.some(change=>visit(change.target)))return {...plan,changes:[],error:'This relink would create a reference cycle.'}}
 return plan;
}
